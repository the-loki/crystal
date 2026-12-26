# 指数高度雾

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

世界 Y 轴向上。每层在高度 `height` 处的消光系数为 `density`，沿高度按 `density × exp(−falloff × (y − height))` 变化。`density` 和 `falloff` 的单位都是世界长度的倒数。衰减为零表示均匀介质。两层共享散射颜色，光学厚度相加。沿视线在 `start` 和场景交点之间积分，最多至 `distance`。几乎水平的射线采用极限展开，避免小量相减。`sky: false` 保留深度为 1 的背景。

`color` 是线性环境散射色。`sun` 控制定向光贡献，`anisotropy` 控制散射方向，范围为 −0.95 到 0.95，零为各向同性。正值在朝向光源时产生较强光晕。此路径直接积分密度，不对每个采样点求阴影。两个层级和取值含义参考 [Exponential Height Fog](https://dev.epicgames.com/documentation/en-us/unreal-engine/exponential-height-fog-in-unreal-engine)。参数单位按 Crystal 的世界坐标约定。

`fog.inspect()` 报告当前模式和分配。高度模式只保留 256 字节 CPU 常量和同尺寸 GPU 缓冲。通过混合单元应用散射和透射，不复制全尺寸场景色。四倍 MSAA 会分别计算不同深度样本的雾，取平均后与已解析颜色混合，轮廓处为近似值。验收使用 `pnpm test:gpu`，覆盖横向与斜向积分、双层、天空、预曝光、MSAA 和资源回收。
