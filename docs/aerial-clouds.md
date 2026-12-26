# 飞行中的体积云与场景深度

[天空全景](sky.md)负责背景、光照和环境探针。飞行器需要穿入云层，或山体高于云底时，额外引入 `@crystal/sky/aerial`，让同一片云遮住远处几何。只做地面赛车时可以省去这条通道。两种路径共用天气参数、三维噪声和大气查找表。

## 挂接视图

```ts
import { Atmosphere, daylight } from "@crystal/sky";
import { AerialClouds } from "@crystal/sky/aerial";
import { createView, createTemporalUpscaler } from "@crystal/view/standard";

const sky = new Atmosphere(device, { width: 2048, memory });
const view = createView(device, format, {
  sky,
  memory,
  effects: { temporal: createTemporalUpscaler },
  resolution: "native",
});
const clouds = new AerialClouds(device, sky, { memory, mode: "full", steps: 56 });
const detach = clouds.attach(view);

function draw(encoder, target, frame) {
  sky.update(encoder, {
    ...daylight,
    horizon: "planet",
    position: frame.camera.position,
    time: frame.time ?? 0,
    clouds: {
      base: 1290,
      thickness: 1950,
      coverage: 0.406,
      density: 9.4,
      scale: 1.12,
      convection: 0.9,
      cirrus: 0.14,
      offset: [2170, 2100],
      distance: 97000,
      steps: 56,
    },
  });
  view.render(encoder, target, { ...frame, environment: sky.environment() });
}
```

- 使用透视相机和反向 Z。示例中 TSR 已启用深度采样。自行创建 `SceneView` 且没有时域、雾或表面数据时，指定 `sampleDepth: true`。相机位置、`metersPerUnit`、时间和天气来自同一次 `sky.update`，避免穿云时背景和几何错位。高空镜头可把全景宽度增到 4096 以保留远处云边。
- `attach` 将合成放在雾之后、TAA 或 TSR 之前。没有时域时放在调色之前。最后再绘制屏幕 UI。开启体积雾或高度雾时建议 `frame.fog.sky = false`，避免重复覆盖天空。远景雾与云分开积分，没有求解同一体积内的混合散射。
- 自定义图可直接调用 `clouds.render(encoder, hdr, renderer.screenInputs())`，原地混合已预曝光的 `rgba16float`，保留原有 alpha。`hdr` 应是单采样渲染附件，深度应为等尺寸的单采样或四重采样 `depth32float` 纹理。每个观察点使用自己的合成实例。一个实例在同一编码器内只合成一次。
- `clouds.configure({ mode: "off" })` 保留全景中的云并释放合成缓冲。再次切回 `"full"` 或 `"half"` 可恢复。停用天气中的云会释放噪声纹理，下一次合成时释放合成资源。调用 `detach()` 可单独卸载通道，`clouds.destroy()` 也会自动卸载。视图与天空仍由宿主分别销毁。

## 遮挡与取样

反向 Z 清屏值为 0。背景已包含全景云，合成时原样保留。几何像素按当前带抖动的投影视锥重建到表面的距离。CPU 在求逆前先把坐标平移到相机附近，减小大坐标的浮点误差。

射线在到达云层之前遇到物体就停止。物体位于整层云之后时，直接取全景中同方向的辐亮度和透射率，扣除透过云层的晴空分量。物体处于云中时沿同一条射线只积分到表面，透射率接近完整云列或穿过云底的空白区域时平滑过渡到全景。最后用云本身的光加上透射后的场景光。这个过程不再混合太阳、月面、星点或日冕。

四重采样深度采用最近表面和覆盖比例近似。多种几何交叠时可能低估较远样本的云量。透明物体没有独立深度，使用所在像素的不透明表面深度。云层没有独立运动向量，传送或瞬间切换天气时调用 `view.reset()`。

## 独立预算与诊断

`mode` 默认 `"full"`，按场景分辨率直接混合。可独立设置 `steps` 为 4 到 96 的整数，默认 56。该上限约束每条截断射线的积分段数，空白段和已遮光的剩余段会被跳过。建议先与全景步数保持一致，再按视点和预算降低。每段的密度过滤和自阴影取样与全景相同。

`"half"` 在每个方向减半并向上取整。重建时按全分辨率深度过滤相邻的四个结果，找不到同一表面的样本时补算该像素，保护薄机翼和山脊。近处大面积几何穿过云层时可节省积分成本。大部分像素能直接复用全景时，多一次重建可能更慢。

`aerialSize(width, height, mode)` 预估额外分配。启用时 CPU 和 GPU 参数各 80 字节。`"full"` 不分配中间纹理，`"half"` 在 2560 × 1440 时新增一张 1280 × 720 的 `rgba16float`，占 7,372,800 字节。共享的 `Memory` 在分配前保留预算，并等待队列完成后归还。调整尺寸时应为新旧纹理的短暂重叠预留空间。

以下是 Chromium 在一台 NVIDIA Blackwell 设备上的 GPU 时间戳参考。使用 2560 × 1440、2048 × 1024 全景、边长 96 的噪声纹理和 56 步。每组预热 16 帧、采样 40 帧。只计算额外的合成通道，半分辨率还包含重建，排除全景更新、场景渲染和调色。每个单元格按中位数与 P95 列出。

| 视点                      | 全分辨率，毫秒 | 半分辨率，毫秒 |
| ------------------------- | -------------: | -------------: |
| 240 米，云下              |  0.102 / 0.103 |  0.100 / 0.101 |
| 2100 米，云中             |  0.167 / 0.171 |  0.229 / 0.234 |
| 3200 米，俯看云顶         |  0.176 / 0.179 |  0.204 / 0.207 |
| 2900 米，低云穿过满屏山坡 |  0.816 / 0.827 |  0.457 / 0.468 |

`clouds.inspect()` 返回挂接状态、实际射线尺寸、参数和中间纹理占用、已录制帧数及最近一次合成是否有效。引入 `@crystal/sky/agent` 后调用 `catalog.install(aerialOperations(clouds))`，即可按需发现 `sky.aerial.stats` 与 `sky.aerial.set`。前者需要读权限，后者需要写权限，支持单独调整模式或步数。天气和日蚀仍使用 `skyOperations`。

`pnpm test:gpu` 覆盖近物、远山、稀疏和密集云、单像素边界、MSAA、单位缩放、预曝光、图切换、取消帧、预算不足、权限和卸载回收。
