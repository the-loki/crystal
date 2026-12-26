# WebGPU 场景后处理

`@crystal/post` 默认接收已经过色调映射的 SDR 场景，也可接收线性 HDR 场景。两种模式都在线性空间处理，输出到单采样 SDR 目标。它只使用本帧颜色，适用于浏览器。原生时域超分另需运动、深度和历史数据。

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

开启 `hdr` 后，`post.sceneFormat` 为 `rgba16float`，场景的天空、灯光和自发光都保留超过 1 的亮度。渲染器先乘以 `environment.exposure` 做预曝光。后处理按预曝光后的亮度提取辉光，把光晕加回场景，再调整曝光和颜色，最后使用和渲染器 SDR 路径相同的色调映射曲线。想单独调整显示亮度而不改变辉光阈值，可设置后处理的 `exposure`。最终格式仍由构造器的 `format` 指定，适用于普通 SDR 屏幕。

调用 `source` 后可借用 `post.sourceTexture()` 取得场景单采样颜色纹理，包括开启 MSAA 时的解析结果。可在同一编码器中采样或复制该纹理。它由后处理器持有，下一帧会覆盖内容，调整尺寸或销毁处理器会使旧纹理失效。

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

`new PostProcessor(device, format, { memory: engine.resources })` 可与渲染器使用同一份[共享预算](resources.md)。常量各占 48 字节 RAM 和 VRAM。场景颜色按每像素 SDR 4 字节或 HDR 8 字节计，辉光的四个 RGBA16F 中间目标按各级实际像素数乘 8 计，奇数边长向上取整。关闭辉光无需这些中间目标。

调整尺寸或开启辉光前会先申请新目标，预算不足抛出 `BudgetError`，原有尺寸和计划继续有效。可保持原尺寸、关闭辉光重新编码。替换或销毁的纹理在 GPU 队列完成前继续计入显存。最终画布或离屏输出由调用者维护。

辉光中间纹理由[渲染图的瞬态纹理分配器](graph.md)管理。`post.inspect().transients` 包含实际槽数、估算占用、复用节省与资源寿命。不同尺寸的层不会共用同一槽。关闭辉光时通道和对应的瞬态纹理一起移除。
