# WebGPU 时域超分

`@crystal/taa` 的 `TemporalUpscaler` 从低分辨率场景恢复到显示尺寸，再交给[后处理](post.md)做辉光和色调映射。适合内部渲染像素较贵、有可靠深度和速度的 3D 场景。原尺寸抗锯齿可继续用 [TemporalAA](taa.md)。输入缺少历史、运动或深度时可直接选空间放大。两条时域路径共用历史分配、采样检查、提交回滚和 Agent 操作，每个视图选其中一条。

这里的 TSR 指 Crystal 自研的 temporal super resolution。算法参考 [Epic 对历史重投影与拒绝的说明](https://dev.epicgames.com/documentation/en-us/unreal-engine/temporal-super-resolution-in-unreal-engine)及 [AMD 对抖动、速度和反应遮罩的约定](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-temporal/)，由项目自己的 WGSL 实现。它没有调用 UE TSR 或厂商 SDK，不提供历史复活、帧生成或原生设备互操作。[原生时域接入契约](temporal.md)单独维护。

## 接入一个视图

下面的 `engine` 为已创建的引擎。`prepareScene(renderer)` 由应用提供，返回函数，按显示宽高比和模拟时间给出未抖动的相机、批次、环境以及切镜时的 `resetHistory`。

```ts
import { Renderer } from "@crystal/renderer";
import { PostProcessor } from "@crystal/post";
import { TemporalUpscaler } from "@crystal/taa";
import { taaOperations } from "@crystal/taa/agent";

const { device, format } = engine.surface;
const memory = engine.resources;
const renderer = new Renderer(device, "rgba16float", { memory, motion: true });
const post = new PostProcessor(device, format, { memory, hdr: true });
const tsr = new TemporalUpscaler(device, { memory });
const scene = prepareScene(renderer);

engine.use({
  name: "landscape",
  systems: [],
  operations: taaOperations(tsr, "landscape.tsr"),
  draw({ encoder, view, width, height, time }) {
    const w = Math.max(1, Math.round((width * 2) / 3));
    const h = Math.max(1, Math.round((height * 2) / 3));
    renderer.render(encoder, tsr.source(w, h), {
      ...scene(width, height, time),
      width: w,
      height: h,
      msaa: false,
      time,
      jitter: tsr.jitter(w, h, width, height),
    });
    post.source(width, height);
    tsr.resolveTo(encoder, tsr.sourceTexture(), renderer.temporalInputs(), post.sourceTexture());
    post.render(encoder, view, { bloom: 0.09 });
  },
  dispose() {
    tsr.destroy();
    post.destroy();
    renderer.destroy();
  },
});
```

- 让世界、低分辨率雾和透明发光物先写入或合成到同一个低分辨率 HDR 结果，再重建到全尺寸。使用渲染图时给每次写入不同资源名。UI 和不需要重建的叠加物放到显示转换后。每视图独立创建实例，每次提交前调用一次 `resolveTo`。
- `source(w,h)` 返回可复用视图。`sourceTexture()` 返回其纹理，允许渲染、采样、复制入和复制出。下一次改变尺寸或销毁对象后，原纹理失效。已有自己的场景颜色时可跳过这两个方法，将外部纹理传给 `resolveTo` 的第二个参数。全尺寸目标由调用方持有，必须与输入分离。同一渲染通道不能一边写颜色附件一边采样同一子资源，详见 [WebGPU 用途兼容性](https://www.w3.org/TR/webgpu/#compatible-usage-list)。
- 所有输入为同一设备、单采样、单层和单级的二维可采样纹理。目标为单采样 `rgba16float` 渲染附件。每条边的输出尺寸不小于对应输入尺寸，比例允许约一个渲染像素的取整误差。调整视野时要保持投影与显示宽高比一致。

| 输入     | 约定                                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 场景颜色 | `rgba16float` 线性、已预曝光，保留超过 1 的高光。历史以本帧与上帧的预曝光比重定标。                                                                                                   |
| 深度     | `depth32float`，来自已抖动投影，默认近端 0、远端与背景 1。`invertedDepth: true` 时近端 1、远端与背景 0。                                                                              |
| 速度     | `rg16float`，当前到前一帧、无抖动、渲染像素，右和下为正。绘制运动实例时保留稳定的 `motionId`。                                                                                        |
| 抖动     | `jitter(w,h,W,H)` 给出半个渲染像素以内的偏移。将它直接交给[渲染器](renderer.md#单采样深度与运动向量)，避免再次修改投影。                                                              |
| 反应遮罩 | 第五个参数传 `{ reactive: mask }`。纹理为低分辨率 `r8unorm`。0 使用正常历史，1 只取当前帧空间估计，中间值连续降低历史权重。可覆盖水波、烟花和缺速度的透明像素。省略时不分配额外遮罩。 |

## 重建和历史有效性

1. 抖动使用成对、中心对称的二进制与三进制低差异序列。周期按 `min(64, 2 ceil(4 W H / (w h)))` 取值。宽高放大两倍时为 32 相位。重复查询保持不变，成功编码推进相位，手动重置回到起点。
2. 每个输出像素按两轴实际比例逆映射到输入，补回本帧投影抖动。用 3×3 邻域求当前帧空间估计、颜色范围及最近深度。未抖动的速度在两轴分别换成输出像素，重投影到未抖动的全尺寸历史。逐个历史采样点检查边界与深度，用当前颜色范围裁剪旧值。前后层速度冲突时舍弃历史。在抖动把前景邻格移入深度范围时，还会尝试匹配中心表面。
3. 静止时按真实采样点离输出像素中心的距离累积，避免把同一份低分辨率插值平均许多次。运动加快时提高当前空间估计的权重。首帧、切镜和未找到对应表面时使用空间估计。静止窄线两侧若同时有明显深度落差，且沿线仍有相同表面，允许用一次有效命中补下一帧漏采。此标志保存在内部深度符号中，公开读回仍为非负深度。
4. 调用 `tsr.reset()` 丢弃历史。切镜时同时向渲染器传 `resetHistory: true`，避免跨镜头使用旧矩阵。深度方向改变时丢弃旧历史。输出尺寸变化会重建历史。只改输入尺寸时，如果渲染器报告 `reset`，保留原分配但放弃历史内容。Crystal 渲染器目前在尺寸变化时这样处理。只有外部生产者能提供跨尺寸的有效速度且 `reset: false` 时才会在同一输出网格上继续重投影。
5. 使用[受管提交](graph.md#提交和追踪)时，后续通道同步抛错会撤回本帧计数和相位并使历史失效。自行放弃裸编码器需手动重置，设备丢失后需换设备重建。暂停期间重复预览仍会编码并积累历史。时间大幅跳跃、场景瞬时换装或照明突变可由应用主动重置。

反向 Z 直接比较原始 `depth32float` 深度，取邻域最大值，用其 2% 作为历史匹配容差。薄线检测也保留原始深度精度。切换方向时不跨方向重投影，读回深度沿用当前方向。

局限包括细线消失时可能多保留一帧、斜向细碎几何仍会闪烁，以及透明和无速度的材质变化仍可能拖影。反应遮罩能减少拖影，也会降低该区域的时间稳定性。高倍率下采样覆盖变稀，周期有上限。选择倍率前应对照同场景的全尺寸和空间放大结果。

## 预算和操作

`inspect()` 可直接读取，也可用示例前缀调用 `landscape.tsr.stats`。`renderWidth/renderHeight` 是输入尺寸，`width/height` 是输出尺寸。`phaseCount`、`jitter`、`invertedDepth`、`reactive`、`valid`、`sinceReset` 和 `lastReset` 报告最近一次编码的状态。`inputChange` 将输入尺寸过渡标为 `reset` 或 `reproject`，其他帧为 `steady`。读取状态不触发 GPU 回读。

`landscape.tsr.sample({x,y})` 需要调试权限，坐标为输出像素，原点左上。对应的 `readPixel` 在提交后返回线性 HDR、深度及 1 至 8 的有效累计权重 `age`。起始值为 1，它可以是小数，不能当作实际帧数。`landscape.tsr.reset` 需要写权限。

| 分配         | 计费                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| 参数         | RAM 和显存各 16 字节。                                                                                  |
| 低分辨率颜色 | 使用 `source` 时 `sourceBytes = 8 w h`。仅使用外借纹理时为 0。                                          |
| 全尺寸历史   | `historyBytes = 24 W H`。两套 `rgba16float` 颜色和权重加 `r32float` 深度，1920×1080 共 47.46 MiB。      |
| 其他         | 调试像素临时计入 RAM 和显存各 12 字节。渲染器的深度、速度与变换，外借遮罩和后处理目标由各自所有者登记。 |

通过 `memory` 与其他插件共享[资源预算](resources.md)。改变尺寸需要同时容纳新资源和仍在队列中的旧资源。预算拒绝后可降低尺寸重试或改用空间放大。最后一次提交后调用 `destroy()`，GPU 资源退账等待队列完成。稳定态复用内部视图和绑定组，重建通道一次写入两个历史附件和后处理源，标签为 `TSR reconstruct`。

## 实测与复验

运行 `pnpm test:gpu` 的[时域超分用例](../packages/taa/test/upscale.ts)。在一台 NVIDIA Blackwell 的无头 Chromium 上，32×32 输入重建至 64×64，固定正交相机与发光三角形。参考值按每个输出像素 16×16 子样本的几何覆盖率计算，先乘线性亮度再做相同的显示映射。下表是显示图红通道 8 位码值的全图绝对偏差之和，越小越好。

| 路径                                    | 相对参考图的偏差 | 相邻帧变化 |
| --------------------------------------- | ---------------: | ---------: |
| [Catmull–Rom](post.md) 空间放大，未抖动 |           26,590 |     未采样 |
| TSR 预热 32 帧后再采 32 帧的均值        |            1,781 |        254 |

另一项用一根宽度恰为一个输出像素的竖线，连续 32 帧均看到线条，邻格红色累计量为 0。测试还覆盖物体和相机移动、移除前景、预曝光、切镜、遮罩、67×45 输出、1×1 边界、尺寸切换、外部纹理、权限、取消提交、预算耗尽与销毁。

同一设备上另测一条静止、宽一个输出像素的竖线。32×32 放大至 64×64，预热 32 帧后连续读取 32 帧。正向深度 0.25 和反向深度 2⁻²⁸ 均命中 32 帧，右邻像素累计红通道为 0。移除后第二帧已无残影。该用例不代表斜线、运动和遮罩边缘的表现。

一次单独的 GPU 时间戳测量使用相同的静止三角形和视图，关闭遮罩，逐帧标记 `TSR reconstruct`，丢弃前 16 帧，统计随后 60 帧，按最近秩取分位数。可用[GPU 追踪](engine.md#按需测量-gpu-耗时)在实际游戏中复测。

| 内部 → 输出          | GPU P50 毫秒 | GPU P95 毫秒 |
| -------------------- | -----------: | -----------: |
| 853×480 → 1280×720   |       0.0152 |       0.0158 |
| 960×540 → 1920×1080  |       0.0282 |       0.0290 |
| 1280×720 → 1920×1080 |       0.0282 |       0.0322 |

上述数字仅覆盖这台设备上静态合成用例的重建通道。它们不含场景、后处理、CPU、呈现或截图时间。实际项目需用相同输出尺寸同时比较整帧时间、峰值内存和运动画质。
