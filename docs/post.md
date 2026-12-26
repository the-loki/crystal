# WebGPU 场景后处理

`@crystal/post` 默认接收已经过色调映射的 SDR 场景，也可接收线性 HDR 场景。两种模式都在线性空间处理，输出到单采样 SDR 目标。默认只使用本帧颜色，HDR 模式可选用自动曝光保留跨帧亮度历史。原生时域超分另需运动、深度和历史数据。

```ts
import { PostProcessor } from "@crystal/post";

const post = new PostProcessor(device, format);

function draw(frame, target) {
  const encoder = device.createCommandEncoder();
  renderer.render(encoder, post.source(frame.width, frame.height), frame);
  post.render(encoder, target, {
    bloom: 0.16,
    threshold: 0.68,
    antialias: true,
    sharpness: 0.12,
    contrast: 1.02,
    saturation: 1.06,
    temperature: 0.03,
    vignette: 0.12,
  });
  drawUI(encoder, target);
  device.queue.submit([encoder.finish()]);
}
```

场景、后处理和 UI 可共用一个编码器。UI 通道在最后加载已有颜色，使用 `loadOp: "load"`。每个处理器在下次调用前先提交上一帧。结束时调用 `post.destroy()`，宿主管理设备、渲染器和最终目标。

## 线性 HDR

```ts
const post = new PostProcessor(device, format, { hdr: true, memory });
const renderer = new Renderer(device, post.sceneFormat, { memory });
renderer.render(encoder, post.source(frame.width, frame.height), frame);
post.render(encoder, target, { bloom: 0.08, threshold: 1.2, exposure: 1 });
drawUI(encoder, target);
```

开启 `hdr` 后，`post.sceneFormat` 为 `rgba16float`，场景的天空、灯光和自发光都保留超过 1 的亮度。渲染器先乘以 `environment.exposure` 做预曝光。后处理按预曝光后的亮度提取辉光，把光晕加回场景，再调整曝光和颜色，默认使用和渲染器 SDR 路径相同的色调映射曲线。想单独调整显示亮度而不改变辉光阈值，可设置后处理的 `exposure`。最终格式仍由构造器的 `format` 指定，适用于普通 SDR 屏幕。

需要分开控制暗部、高光、日光白平衡和分离色调时，可在创建 HDR 处理器或视图时传入[电影调色](film.md)模块。它复用最终显示通道，给已有常量缓冲增加 64 字节。

调用 `source` 后可借用 `post.sourceTexture()` 取得场景单采样颜色纹理，包括开启 MSAA 时的解析结果。可在同一编码器中采样或复制该纹理。它由后处理器持有，下一帧会覆盖内容，调整尺寸或销毁处理器会使旧纹理失效。

## 自动曝光

只在 HDR 视图调用一次 `autoExposure`。每一帧在场景和时域重建写完后调用 `post.render`，最后再绘制原生分辨率的 UI。每个独立相机使用自己的 `PostProcessor` 和历史。下面从引擎的游戏时间计算间隔，暂停重绘时传入的 `dt` 为零。

```ts
import type { Frame } from "@crystal/engine";
import { PostProcessor } from "@crystal/post";

const post = new PostProcessor(device, format, { hdr: true, memory });
post.autoExposure({
  low: 0.1,
  high: 0.95,
  min: 0.25,
  max: 4,
  gray: 0.18,
  brighten: 1,
  darken: 0.25,
});

let previous = 0;
function present(frame: Frame, preExposure = 1, cut = false) {
  const dt = Math.max(0, frame.time - previous);
  post.render(
    frame.encoder,
    frame.view,
    { exposure: 1, bloom: 0.08, threshold: 1.2 },
    { dt, preExposure, reset: cut },
  );
  frame.afterSubmit(() => {
    previous = frame.time;
  });
}
```

`preExposure` 传入场景颜色已乘的系数，通常是 `environment.exposure ?? 1`。使用 [TAA](taa.md) 时先调用 `taa.resolve`，然后用 `renderer.temporalInputs().preExposure`。如果使用时域超分，让重建器把解析后的线性 HDR 写到 `post.source`，传入这个输出实际携带的预曝光。已经完成曝光或色调映射的画面不适合作为测光输入。屏幕文字、菜单和独立 UI 应渲染到最终目标。已烘入场景纹理的内容都会参与测光。

### 数值和顺序

参考 [Epic 的自动曝光说明](https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-exposure-in-unreal-engine)，按场景的对数亮度建立 64 桶直方图，截取亮度百分位后计算中间灰。Crystal 使用线性曝光倍率和以秒计的时间常数。它对整张图使用一个曝光值，不要求光照按现实单位标定。

1. `Exposure histogram` 读取辉光提取前的场景。用线性 RGB 的 Rec. 709 权重计算亮度，再除以预曝光。亮度以 2 为底取对数，截在 −16 至 16，每桶半档。全黑样本计入首桶。水平和垂直分别最多取 512 个样本，小图逐像素读取。大图每格选取一个固定偏移的像素，减轻周期性纹理移动引起的闪烁。细小高光仍可能被漏采。
2. `Eye adaptation` 保留 `low` 与 `high` 间的样本，边界桶按所占比例计权。每桶还累积桶内位置的定点和，使用桶内样本的对数亮度均值，避免把同一桶的所有值都当成中心值。若截取后的对数均值为 `L`，则目标曝光为 `clamp(gray × 2⁻ᴸ, min, max)`。
3. 在曝光的对数域中以 `1 − exp(−dt / τ)` 向目标插值。增加曝光时取 `brighten`，减小曝光时取 `darken`。经过一个时间常数，剩余差值约为初始差值的 37%。
4. GPU 将 `当前曝光 × PostOptions.exposure / preExposure` 写入显示通道。辉光仍按预曝光后的场景颜色提取，合成后统一调整曝光、调色、色调映射。改变预曝光可能改变辉光阈值对应的场景亮度。若阈值要保持在相同的场景亮度，传入 `threshold: sceneThreshold * preExposure`。

后处理第三参可直接使用[空间体积](volumes.md)混合后的 `post`。第四参专门描述帧间隔、已应用的预曝光和切镜。省略时按 1/60 秒、预曝光 1、连续镜头处理。

| 参数                 | 默认值    | 有效范围                                  |
| -------------------- | --------- | ----------------------------------------- |
| `low`、`high`        | 0.1、0.95 | 0 到 1 的分位数，上下限至少相差 1/65536   |
| `min`、`max`         | 0.25、4   | 目标倍率 1/65536 至 65536，允许上下限相等 |
| `gray`               | 0.18      | 期望的线性中间灰 1/65536 至 1             |
| `brighten`、`darken` | 1、0.25   | 有限正秒数                                |
| `dt`、`preExposure`  | 1/60、1   | 有限非负秒数，预曝光倍率 1/65536 至 65536 |

开启时手动显示曝光范围为 0 至 65536。输入应是有限的线性 HDR 颜色。极大或极小的预曝光若已导致半精度颜色溢出或精度损失，测光无法还原原始场景。

### 暂停、重置和停用

- 首个提交的帧直接使用当前目标。切镜、瞬移或时间跳转时传入一次 `reset: true`，也可提前调用 `post.resetExposure()`。重置优先于锁定和零时间步。重置请求会保留到下一次有效提交。丢弃编码器不会推进 GPU 历史。
- `dt: 0` 保持当前曝光。`post.lockExposure(true)` 持续锁定，传 `false` 恢复。锁定期间仍测光并补偿预曝光，可比较目标与锁定值。改变尺寸、切换辉光或再次传入选项会保留历史。每次设置选项时，未填的配置恢复默认值。
- `post.autoExposure(false)` 停止测光并释放缓冲。再次启用时从新画面开始。停用后恢复普通手动曝光，画面亮度可能发生跳变。请在帧之间切换或销毁。前一帧的编码器必须已经提交或丢弃。整个视图结束时调用 `post.destroy()`。
- 默认关闭，未启用时不创建测光管线、缓冲或计算通道。开启后额外计入 48 字节 RAM 和 592 字节显存，含控制常量和 544 字节的直方图及历史。分配前检查共享预算。若遇到 `BudgetError`，仍可手动曝光，或释放资源后重新启用。关闭和销毁后的显存计费保留到在途命令结束。

### 诊断与 Agent

常规渲染只有两个额外计算通道，工作组用 [WGSL 原子操作](https://www.w3.org/TR/WGSL/#atomic-builtin-functions)汇总直方图，曝光经 [WebGPU 缓冲复制](https://www.w3.org/TR/webgpu/#dom-gpucommandencoder-copybuffertobuffer)写入现有显示常量。无须等待 CPU 读回。用 `post.inspect().passes` 查看通道顺序，有 GPU 时间戳时可通过[引擎帧追踪](engine.md)测量当前设备的开销。

```ts
import { exposureOperations } from "@crystal/post/agent";

engine.use({
  name: "exposure-tools",
  systems: [],
  operations: exposureOperations(post),
});
```

| 操作                 | 权限    | 直接调用                    | 结果                                                                                          |
| -------------------- | ------- | --------------------------- | --------------------------------------------------------------------------------------------- |
| `exposure.stats`     | `read`  | `post.exposureStatus()`     | 设置、开关、锁定、读回占用及缓冲字节数                                                        |
| `exposure.histogram` | `debug` | `await post.readExposure()` | 最近一次提交的帧数、64 桶计数、样本量、截取后的对数均值、目标曝光、当前曝光、预曝光和显示乘数 |
| `exposure.lock`      | `write` | `post.lockExposure(true)`   | 传 `{ locked: true }` 锁定，改为 `false` 解锁                                                 |
| `exposure.reset`     | `write` | `post.resetExposure()`      | 请求下次提交时重置                                                                            |

适配器可传第二个参数替换操作前缀，便于区分多个视图。启停由宿主管理。只在排查时读回直方图，每次临时计入 RAM 和显存各 544 字节，每个测光器同时只接受一次。禁用、尚无有效提交、预算不足或读回未结束时会拒绝请求。显示乘数已包含手动曝光和预曝光补偿，请勿再把它乘回场景。

## 参数与顺序

| 参数                                 | 默认值 | 作用                                                                     |
| ------------------------------------ | ------ | ------------------------------------------------------------------------ |
| `upscale`                            | false  | 开启九次纹理采样的 Catmull–Rom 空间重建。关闭时线性过滤。                |
| `antialias`                          | false  | 根据邻域亮度差沿轮廓平滑，抑制高反差锯齿。                               |
| `sharpness`                          | 0      | 范围 0 至 1，按局部对比度减少过冲并限制在邻域颜色范围内。                |
| `bloom`                              | 0      | 非负辉光强度，零值移除全部辉光中间纹理与通道。                           |
| `threshold`                          | 0.72   | 按线性 RGB 的最亮通道提取高光。SDR 范围 0 至 1，HDR 默认 1，可取非负值。 |
| `exposure`、`saturation`、`contrast` | 1      | 非负乘数，依次调整亮度、饱和度和围绕 0.18 灰的对比度。                   |
| `temperature`                        | 0      | 范围 −1 至 1，正值增强红色、减弱蓝色。                                   |
| `vignette`                           | 0      | 范围 0 至 1，控制画面边缘渐暗的程度。                                    |

`source(width,height)` 的物理像素尺寸必须与渲染器帧尺寸相同。可以用 80% 的场景宽高配合 `upscale: true` 输出到全分辨率目标。输出尺寸由目标视图决定，保持输入与输出宽高比一致可避免拉伸。尺寸变化时重新分配内部纹理。支持 RGBA8 和 BGRA8 的 UNORM 与 sRGB 视图，构造器的格式应与最终目标一致，渲染器格式使用 `post.sceneFormat`。SDR 采样时通过 [WebGPU 兼容视图](https://www.w3.org/TR/webgpu/#dom-gputexturedescriptor-viewformats)读取 sRGB，在 [sRGB 附件](https://www.w3.org/TR/webgpu/#texture-formats)上由硬件编码，普通 UNORM 目标由着色器编码。

`post.inspect().passes` 给出当前通道。辉光开启时，先以 1/2 尺寸提取亮部，再用帐篷滤波降到 1/4、1/8 和 1/16，在最终通道叠加三层光晕。这个步骤遵循[多尺度辉光](https://dev.epicgames.com/documentation/en-us/unreal-engine/bloom-in-unreal-engine)的思路。SDR 输入无法恢复色调映射前被压缩的亮度。空间缩放使用[相邻权重合并为线性采样](https://developer.nvidia.com/gpugems/gpugems2/part-iii-high-quality-rendering/chapter-20-fast-third-order-texture-filtering)的办法。边缘平滑参考 [NVIDIA 的 FXAA 亮度与边缘检测说明](https://developer.download.nvidia.com/assets/gamedev/files/sdk/11/FXAA_WhitePaper.pdf)，使用本包自己的局部滤波实现。动态场景仍可能出现亚像素闪烁。

`pnpm test:gpu` 在离屏图像上检验中性色、曝光、饱和度、边缘、锐化、奇数宽高缩放、辉光开关、单像素输入以及最后叠加的 UI。HDR 测试读取半精度纹理，验证高亮几何和天空预曝光、辉光阈值、重建时的动态范围以及色调映射顺序。此路径不调用任何厂商运行库。

## 共享资源预算

`new PostProcessor(device, format, { memory: engine.resources })` 可与渲染器使用同一份[共享预算](resources.md)。基础常量各占 48 字节 RAM 和 VRAM。装入电影调色后各占 112 字节。场景颜色按每像素 SDR 4 字节或 HDR 8 字节计，辉光的四个 RGBA16F 中间目标按各级实际像素数乘 8 计，奇数边长向上取整。关闭辉光无需这些中间目标。

调整尺寸或开启辉光前会先申请新目标，预算不足抛出 `BudgetError`，原有尺寸和计划继续有效。可保持原尺寸、关闭辉光重新编码。替换或销毁的纹理在 GPU 队列完成前继续计入显存。最终画布或离屏输出由调用者维护。

辉光中间纹理由[渲染图的瞬态纹理分配器](graph.md)管理。`post.inspect().transients` 包含实际槽数、估算占用、复用节省与资源寿命。不同尺寸的层不会共用同一槽。关闭辉光时通道和对应的瞬态纹理一起移除。
