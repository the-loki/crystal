# 屏幕空间反射

`@crystal/reflections` 用当前视口内的 HDR 颜色、几何表面和深度生成镜面反射。适合湿路面、车漆、金属与抛光石材。没有射线命中时保留原来的[环境光](environment.md)。如果水面需要完整显示屏幕外物体，可采用[千灯山的镜像相机](../examples/momiji/scene.ts)。

## 挂到渲染图上

```ts
import { Reflections } from "@crystal/reflections";
import { reflectionOperations } from "@crystal/reflections/agent";
import { SceneView } from "@crystal/view";

const { device, format } = engine.surface;
const memory = engine.resources;
const view = new SceneView(device, format, { memory, surfaceData: true });
const effect = new Reflections(device, { memory, mode: "half", steps: 72 });
const detach = effect.attach(view);

engine.use({
  name: "pavement",
  operations: reflectionOperations(effect),
  draw({ encoder, view: target, width, height, time }) {
    view.render(encoder, target, { width, height, camera, batches, time });
  },
  dispose() {
    detach();
    effect.destroy();
    view.destroy();
  },
});
```

`camera` 和 `batches` 由场景提供。扩展在 `Forward` 之后读取场景色，如已有环境光遮蔽则使用遮蔽后的颜色。后续雾、时域和色调映射改为依赖 `reflected`。通过 `view.graph.preview()` 可以检查依赖。自建管线也可调用 `effect.render(encoder, hdr, renderer.screenInputs())`。传入主视图的单采样 `rgba16float` 纹理，须具备 `TEXTURE_BINDING` 和 `RENDER_ATTACHMENT` 用途及[表面输入](renderer.md#让通道读取表面信息)。每个视图使用独立的效果实例，每次编码后提交。

## 质量与边界

`effect.configure({ mode: "full", maxRoughness: 0.4 })` 替换全部参数，省略项恢复默认。切换画质时可同时调用 `view.reset()`，避免时域历史混合旧画面。

| 参数           | 默认值 | 效果                                                                                        |
| -------------- | ------ | ------------------------------------------------------------------------------------------- |
| `mode`         | `half` | 按宽高的一半投射，再按深度与法线插值。`full` 每像素追踪。`off` 在图内直接透传并归还反射纹理 |
| `distance`     | 45     | 最大世界空间距离                                                                            |
| `thickness`    | 0.2    | 视线方向的深度容差。太大可能穿过遮挡物，太小可能产生空洞                                    |
| `steps`        | 72     | 每条射线最多遍历 4 至 512 次层级或像素边界                                                  |
| `maxRoughness` | 0.52   | 先随粗糙度扩大命中点的采样半径并降低权重，到阈值完全跳过                                    |
| `strength`     | 1      | 0 到 1 的最终权重，0 释放效果资源                                                           |
| `edge`         | 0.08   | 画面每条边留出的渐隐比例，抑制突然断开的反射                                                |

[可复现的 GPU 验收](../packages/reflections/test/browser.ts)覆盖了奇数宽高、镜面映射、粗糙度截止、光源移出视口、天空、预算拒绝、取消帧和 TSR 分辨率切换。调用 `reflectionSize(width, height, mode)` 可提前查费用。在 2560×1440 的半分辨率模式下，五级深度约 4.68 MiB，带置信度的 HDR 变化量约 7.03 MiB。另有 176 字节参数与共享表面附件。调整分辨率期间需要为尚未归还的旧附件留余量。

射线裁剪到视锥后在投影平面沿格子边界前进。五级深度层级记录各区域的最近表面，允许射线直接跳过前方的空区域，可能命中时下降到原像素并检验厚度和朝向。原始场景仅在追踪时采样，再用独立加法通道合成有符号颜色差，保留透明度。相关研究见 [McGuire 与 Mara 的屏幕空间射线](https://jcgt.org/published/0003/04/04/)和 [AMD 分层深度遍历](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/stochastic-screen-space-reflections/)。本实现没有独立随机降噪器。投影之外、被遮挡的背面和亚像素薄物体无法可靠追踪。彩色金属的菲涅耳权重使用标量亮度近似，间接光中镜面占比也是近似，保真度受场景影响。

反射默认使用近面 0、远面 1。若渲染器与相机同时启用 `invertedDepth: true`，深度层级对原始深度取负再求最小值，保留远处浮点精度。重建表面位置时使用与相机矩阵匹配的原始深度，半分辨率过滤按当前深度方向跳过天空。透视视线从相机位置出发，正交投影使用平行的入射方向。

## 给智能体的入口

默认前缀为 `reflections`。读权限下用 `stats` 核对分辨率、预算与有效位。调试权限下用 `sample({ x, y })` 读取场景像素对应的原始射线置信度和带正负号的 RGB 变化量。更改配置或取消一帧后，旧样本立即失效。写权限下用 `set` 设置上表参数。所有调用仍经统一操作目录发现。
