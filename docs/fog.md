# 指数高度雾与体积雾

`@crystal/fog` 读取[当前帧的深度和相机](renderer.md#当前帧的屏幕空间输入)，在解析后的线性 HDR 颜色上合成，再做时域处理、[Bloom 和色调映射](post.md)，最后叠加 UI。每个视图使用自己的实例和一次提交。普通 2D 或 3D 渲染器可省去这个包。

```ts
import { Fog } from "@crystal/fog";
import { Renderer } from "@crystal/renderer";
import { PostProcessor } from "@crystal/post";

const post = new PostProcessor(device, format, { hdr: true, memory });
const renderer = new Renderer(device, post.sceneFormat, { memory, sampleDepth: true });
const fog = new Fog(device, { memory });

function draw(encoder, target, frame) {
  const environment = { ...frame.environment, fogDensity: 0 };
  renderer.render(encoder, post.source(frame.width, frame.height), { ...frame, environment });
  fog.render(encoder, post.sourceTexture(), renderer.screenInputs(), {
    mode: "height",
    layers: [
      { density: 0.012, height: 0, falloff: 0.15 },
      { density: 0.046, height: 0.8, falloff: 1.1 },
    ],
    color: [0.31, 0.47, 0.63],
    distance: 90,
    start: 0.5,
    sky: true,
    sun: 0.8,
    anisotropy: 0.25,
  });
  post.render(encoder, target, { bloom: 0.12, threshold: 1.1 });
}
```

关闭前向内置的距离雾可避免重复消光。传入 `mode: "off"` 时不录制命令。视图退出时分别调用 `fog.destroy()`、`renderer.destroy()` 和 `post.destroy()`。

## 高度与透射

世界 Y 轴向上。每层在高度 `height` 处的消光系数为 `density`，沿高度按 `density × exp(−falloff × (y − height))` 变化。`density` 和 `falloff` 的单位都是世界长度的倒数。衰减为零表示均匀介质。两层共享散射颜色，光学厚度相加。沿视线在 `start` 和场景交点之间积分，最多至 `distance`。几乎水平的射线采用极限展开，避免小量相减。`sky: false` 保留背景。场景深度为 `depth32float`，近面为 1，天空为 0。高度雾和体积雾按相机提供的方向生成透视或平行射线，直接用原始深度和对应的逆矩阵还原世界空间交点。

`color` 是线性环境散射色。`sun` 控制定向光贡献，`anisotropy` 控制散射方向，范围为 −0.95 到 0.95，零为各向同性。正值在朝向光源时产生较强光晕。此路径直接积分密度，不对每个采样点求阴影。两个层级和取值含义参考 [Exponential Height Fog](https://dev.epicgames.com/documentation/en-us/unreal-engine/exponential-height-fog-in-unreal-engine)。参数单位按 Crystal 的世界坐标约定。

`fog.inspect()` 报告当前模式和分配。高度模式只保留 256 字节 CPU 常量和同尺寸 GPU 缓冲。通过混合单元应用散射和透射，不复制全尺寸场景色。四倍 MSAA 会分别计算不同深度样本的雾，取平均后与已解析颜色混合，轮廓处为近似值。验收使用 `pnpm test:gpu`，覆盖横向与斜向积分、双层、天空、预曝光、MSAA 和资源回收。

## 体积雾与局部介质

将同一调用换成下列配置，计算着色器就会沿视线写一张三维的积分纹理。每个格点存储从镜头到对应深度的 RGB 入散射与透射率。最后用实际场景深度做三线性采样。这个过程复用全局高度函数，在各段内加入局部密度，不会再叠加一次高度雾。

```ts
fog.render(encoder, post.sourceTexture(), renderer.screenInputs(), {
  mode: "volume",
  time: frame.time ?? 0,
  layers: [{ height: 0, density: 0.01, falloff: 0.12 }],
  tileSize: 12,
  slices: 48,
  distance: 90,
  color: [0.24, 0.36, 0.45],
  anisotropy: 0.4,
  sun: 1,
  shadows: true,
  lights: 1,
  lightRadius: 0.2,
  volumes: [
    {
      shape: { type: "sphere", center: [0, 1.5, 0], radius: 1.2 },
      density: 0.13,
      blendRadius: 0.6,
      albedo: [1, 0.85, 0.7],
      emission: [0.03, 0.01, 0],
      noise: { scale: [2, 0.8, 1.5], velocity: [0.3, 0.02, 0], amount: 0.8 },
    },
  ],
});
```

- 最多 32 个局部介质。球、旋转盒、胶囊和无限区域与 [ECS 体积](volumes.md)共用形状、过渡半径和权重。可将 `zones.entries()` 的世界空间条目附上 `density` 等介质属性再传入。后处理按相机位置和优先级混合。局部雾按每段的世界位置累加密度、散射与自发光，交换输入顺序不改变光学意义。纯局部雾传 `layers: []`。
- `noise` 为可选的世界空间密度场。`scale` 指三个轴上单个格子的长度，`offset` 是初始位移，`velocity` 是每秒移动的世界距离。形状边界保持不动，内部的消光、散射与自发光随场移动。`amount` 默认 1，设为 0 恢复均匀密度。三层噪声按采样格子的世界跨度逐级衰减，超出分辨能力时回到平均密度。噪声每轴以 4096 格为周期。独立调用时 `time` 为秒，缺省是 0。标准视图复用帧时间，也可以从 `stage.fog.set` 指定 `time` 来冻结和复查一个时刻。
- `albedo` 取 0 到 1，`emission` 是单位长度内的线性发光量，密度为零的粒子也可发光。`lights` 调节点光和聚光对雾的影响。`lightRadius` 限制灯心附近的衰减峰值。方向光遮挡使用当前帧的常规阴影或虚拟阴影。体积采样点经光源矩阵投影后，在光源的反向 Z 深度上加 `shadowBias` 再比较。光源范围外视为受光。关闭 `shadows` 可跳过阴影采样。局部灯目前不投射阴影。
- `tileSize` 为 4 至 64 像素，`slices` 为 4 至 192。第 z 个边界的世界距离为 `start + (distance − start) × (z / slices)²`。每条射线保存起点和所有段的终点。分段内对两层高度密度做解析积分，在中点采样局部形状和照明。过薄的局部雾、强光和窄阴影可能需要减小跨度或提高切片数。这里采用单次散射，没有体积自投影、多次散射和独立跨帧雾历史。
- 配置 `tileSize: 12, slices: 48` 在 2560 × 1440 下占用 214 × 120 × 49 × 8 = 10,066,560 字节三维纹理。另有 CPU 与 GPU 各 256 字节帧参数和 3,584 字节局部介质参数。网格大小变更先申请后替换，预算拒绝时旧网格仍有效。切回高度模式或关闭时释放网格和局部参数，队列中的资源完成后归还预算。

可以在提交后通过 `await fog.readCell(x, y, z)` 读回单个格点。原始读回在预曝光与色调映射之前。取消的受管帧不能采样。通过 `@crystal/fog/agent` 导出的 `fogOperations(fog, "air", apply)` 可以注册 `air.stats`、`air.sample` 以及 `air.set`，分别要求读取、调试和写入权限。宿主的 `apply` 接收新的一组覆盖值，在下一次绘制前替换旧值。传空对象恢复关卡配置，省略回调则不提供写入操作。宿主还应按照可用预算限制参数。

设计参考[局部雾和体积注入](https://dev.epicgames.com/documentation/en-us/unreal-engine/local-fog-volumes-in-unreal-engine)、[体积雾的视距与切片取舍](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-fog-in-unreal-engine)和 [SIGGRAPH 的参与介质课程](https://www.advances.realtimerendering.com/s2015/index.html)。`pnpm test:gpu` 核对解析透射率、空介质、墙后区域、旋转和重叠、投影遮挡、点光、聚光、强制预算拒绝、帧取消、权限与销毁。
