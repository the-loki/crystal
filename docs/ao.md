# 屏幕空间环境遮蔽

`@crystal/ao` 为物体接地处、墙角和窄缝补充间接光遮蔽。屏幕上能看到的几何决定结果。直射光、发光材质和天空保持原有亮度。它与[渲染器](renderer.md)里决定是否跳过实例绘制的层级深度剔除是两个独立开关。

## 与视图组合

```ts
import { AmbientOcclusion } from "@crystal/ao";
import { SceneView } from "@crystal/view";

const view = new SceneView(device, format, {
  memory,
  ao: new AmbientOcclusion(device, { memory }),
});
view.graph.select({ ao: "half" });

function draw(encoder, target, frame) {
  view.render(encoder, target, { ...frame, ao: { radius: 0.8, intensity: 0.9 } });
}
```

[场景视图](view.md)自动启用 `surfaceData` 并强制单采样。可叠加 [TAA](taa.md) 或 [TSR](tsr.md)。`Ambient occlusion` 在 `Forward` 后读取 `hdr`、`depth`、`indirect`、`normalRoughness`，原地修改 `ctx.hdr`，输出逻辑资源 `occluded`。扩展可以在应用雾和时域处理前读取它。选择 `ao: "off"` 时后续效果改读 `hdr`。视图接管传入的 AO 实例，最后调用 `view.destroy()`。

低层用法要求同一设备、同一相机和本帧的附件。先用 `new Renderer(device, "rgba16float", { surfaceData: true, memory })` 构造渲染器，以 `msaa: false` 渲染到单采样 `rgba16float`。随后调用 `ao.render(encoder, hdrTexture, renderer.screenInputs(), { mode: "half" })`。在可覆盖不透明颜色的透明合成、[体积雾](fog.md)、色调映射和 UI 之前执行，保证 HDR 目标和间接光附件对应同一表面。一个实例服务一个视图，每次录制后提交。低层调用者自行销毁 `ao` 和渲染器。

## 参数

| 参数        | 默认值 | 含义                                                                                                   |
| ----------- | ------ | ------------------------------------------------------------------------------------------------------ |
| `mode`      | `half` | `half` 按渲染宽高分别向上取半，`full` 使用完整渲染尺寸，`off` 跳过并释放可见率图。视图里用图选项设置。 |
| `radius`    | 0.8    | 世界空间搜索半径，范围 0.00001 至 1,000,000。按模型单位选择，太大会让薄片和背景互相影响。              |
| `maxPixels` | 64     | 投影后的搜索上限，1 至 512 个渲染像素。限制近处的纹理访问跨度。                                        |
| `bias`      | 0.04   | 抬高接收面切线的正弦阈值，范围 0 至 0.8。可减少平面误遮蔽，过大会损失接触细节。                        |
| `intensity` | 1      | 遮蔽强度，范围 0 至 4。设 0 时与关闭一样释放可见率图。已烘焙 AO 或已有材质遮蔽贴图的资产可调低此值。   |
| `slices`    | 3      | 每点取 1 至 8 个方位切面，增加方向数可减轻放射状噪声。                                                 |
| `steps`     | 4      | 每个半轴取 1 至 12 个深度样本。每点最多访问 `2 × slices × steps` 个候选位置。                          |

`AO horizons` 用本帧抖动后的逆投影还原世界位置，从八面体编码解出着色法线。在旋转的切面两侧按平方间隔搜索遮挡，衰减超过有效半径的样本。用法线加权的可见圆弧积分与无遮挡圆弧积分之比估算可见率。取样图案仅依赖像素位置，静止画面和暂停回放可复现。透视和正交投影默认近面 0、远面 1。若渲染器与相机同时启用 `invertedDepth: true`，遮蔽通道从 `screenInputs().camera` 取得方向，直接用反向深度和对应矩阵还原位置，以深度 0 识别天空。搜索与过滤都会跳过天空。

`AO composite` 根据接收面距离和法线一致性过滤相邻样本并恢复全分辨率。预曝光、距离雾衰减后的间接光来自前向渲染器的独立附件。混合器执行 `hdr.rgb -= indirect.rgb × clamp((1 − visibility) × intensity, 0, 1)`，保留 HDR 的 alpha、间接光源附件和其中的 F0 信息。没有有效表面的像素不贡献遮蔽。没有 AO 独立历史。屏幕外和前景后方的物体无法参与，薄物体可能过暗，半分辨率会跳过部分单像素细节。镜头靠近细小结构时可用全分辨率。

## 诊断和成本

`ao.inspect()` 提供模式、有效性、参数、每点最大候选样本数、可见率图尺寸和字节数。`ao.texture()` 返回原始 `r8unorm` 可见率，1 表示无遮挡。半分辨率的坐标 `(x,y)` 对应渲染像素 `(2x,2y)`。在命令提交后可以用 `await ao.readPixel(x,y)` 异步调试该位置，读到的数值尚未经过过滤或强度调节。关闭、销毁和受管提交取消后不再允许读旧值。普通帧无需读回。

注册 `viewOperations(view, "scene")` 后，`scene.ao.stats` 需要读权限，`scene.ao.sample` 需要调试权限，`scene.ao.set` 需要写权限。发送 `{ mode: "full", radius: 0.6 }` 在下一帧替换覆盖值，发送 `{}` 恢复场景参数和默认半分辨率。低层也可从 `@crystal/ao/agent` 单独引入 `aoOperations(ao, prefix, apply)`，只有提供 `apply` 才注册写入操作。

- `surfaceData` 需要每个渲染像素 12 字节的间接光和表面附件。以 1920 × 1080 为例，共 24,883,200 字节，可与其他屏幕效果共享。图切到 `off` 时渲染器保留这些附件。完全省略 AO 和 `surfaceData` 即可免去这项开销并保留 MSAA。
- AO 自身占用每个可见率像素 1 字节，CPU 和 GPU 各 112 字节帧参数。更换尺寸先向 [Memory](resources.md) 申请新资源，失败时保留原资源。旧纹理销毁后等队列完成再退还预算。
- 下表来自 Chromium 实机，NVIDIA Blackwell，固定室内几何、台阶、球体和墙角，默认 24 个候选位置。时间戳查询预热 16 帧，取后续 60 帧各通道的中位数。不含前向渲染的多目标写入、后处理、驱动编译或 CPU 开销。不同设备和可见表面比例会影响结果。

| 渲染尺寸    | 模式 | 可见率字节 | 遮蔽估算 | 过滤合成 |
| ----------- | ---- | ---------: | -------: | -------: |
| 1280 × 720  | half |    230,400 | 0.030 ms | 0.041 ms |
| 1280 × 720  | full |    921,600 | 0.070 ms | 0.028 ms |
| 1920 × 1080 | half |    518,400 | 0.045 ms | 0.090 ms |
| 1920 × 1080 | full |  2,073,600 | 0.151 ms | 0.059 ms |

`pnpm test:gpu` 核对接地处和开放平面差异、直射光及自发光不变、曝光缩放、单像素和奇数尺寸、相机变换、移除遮挡物、TSR 和雾的顺序、权限、预算拒绝和提交取消。

采样与边界取舍参考 [Intel 对方向切片、近场衰减和滤波的分析](https://github.com/GameTechDev/XeGTAO)、[NVIDIA 的屏幕空间重建研究](https://research.nvidia.com/publication/2012-06_scalable-ambient-obscurance)和 [Epic 的环境遮蔽参数说明](https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-effects-in-unreal-engine)。本实现使用独立的 WGSL 积分与过滤通道，没有接入厂商运行库。
