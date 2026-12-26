# WebGPU 场景后处理

`@crystal/post` 接收已经过色调映射的场景，在显示色对应的线性空间内处理，再输出到单采样目标。它只使用本帧颜色，适用于浏览器。原生时域超分另需运动、深度和历史数据。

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

## 参数与顺序

| 参数                                 | 默认值 | 作用                                                      |
| ------------------------------------ | ------ | --------------------------------------------------------- |
| `upscale`                            | false  | 开启九次纹理采样的 Catmull–Rom 空间重建。关闭时线性过滤。 |
| `antialias`                          | false  | 根据邻域亮度差沿轮廓平滑，抑制高反差锯齿。                |
| `sharpness`                          | 0      | 范围 0 至 1，按局部对比度减少过冲并限制在邻域颜色范围内。 |
| `bloom`                              | 0      | 非负辉光强度，零值移除全部辉光中间纹理与通道。            |
| `threshold`                          | 0.72   | 范围 0 至 1，按线性 RGB 的最亮通道软阈值提取高光。        |
| `exposure`、`saturation`、`contrast` | 1      | 非负乘数，依次调整亮度、饱和度和围绕 0.18 灰的对比度。    |
| `temperature`                        | 0      | 范围 −1 至 1，正值增强红色、减弱蓝色。                    |
| `vignette`                           | 0      | 范围 0 至 1，控制画面边缘渐暗的程度。                     |

`source(width,height)` 的物理像素尺寸必须与渲染器帧尺寸相同。可以用 80% 的场景宽高配合 `upscale: true` 输出到全分辨率目标。输出尺寸由目标视图决定，保持输入与输出宽高比一致可避免拉伸。尺寸变化时重新分配内部纹理。支持 RGBA8 和 BGRA8 的 UNORM 与 sRGB 视图，构造器的格式应与渲染器及最终目标一致。采样时通过 [WebGPU 兼容视图](https://www.w3.org/TR/webgpu/#dom-gputexturedescriptor-viewformats)读取 sRGB，在 [sRGB 附件](https://www.w3.org/TR/webgpu/#texture-formats)上由硬件编码，普通 UNORM 目标由着色器编码。

`post.inspect().passes` 给出当前通道。辉光开启时，先以 1/2 尺寸提取亮部，再用帐篷滤波降到 1/4、1/8 和 1/16，在最终通道叠加三层光晕。这个步骤遵循[多尺度辉光](https://dev.epicgames.com/documentation/en-us/unreal-engine/bloom-in-unreal-engine)的思路，无法恢复色调映射前被压缩的 HDR 强度。空间缩放使用[相邻权重合并为线性采样](https://developer.nvidia.com/gpugems/gpugems2/part-iii-high-quality-rendering/chapter-20-fast-third-order-texture-filtering)的办法。边缘平滑参考 [NVIDIA 的 FXAA 亮度与边缘检测说明](https://developer.download.nvidia.com/assets/gamedev/files/sdk/11/FXAA_WhitePaper.pdf)，使用本包自己的局部滤波实现。动态场景仍可能出现亚像素闪烁。

`pnpm test:gpu` 在离屏图像上检验中性色、曝光、饱和度、边缘、锐化、奇数宽高缩放、辉光开关、单像素输入以及最后叠加的 UI。此路径不调用任何厂商运行库。

## 共享资源预算

`new PostProcessor(device, format, { memory: engine.resources })` 可与渲染器使用同一份[共享预算](resources.md)。常量各占 48 字节 RAM 和 VRAM。场景颜色按每像素 4 字节计，辉光的四个 RGBA16F 中间目标按各级实际像素数乘 8 计，奇数边长向上取整。关闭辉光无需这些中间目标。

调整尺寸或开启辉光前会先申请新目标，预算不足抛出 `BudgetError`，原有尺寸和计划继续有效。可保持原尺寸、关闭辉光重新编码。替换或销毁的纹理在 GPU 队列完成前继续计入显存。最终画布或离屏输出由调用者维护。
