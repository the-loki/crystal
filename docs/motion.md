# 速度缓冲运动模糊

`@crystal/view/motion` 给相机和移动物体添加线性 HDR 运动模糊。它从当前帧的深度、速度与已解析颜色生成一层可合成的模糊颜色。保持 HUD 在 [SceneView](view.md) 之后绘制，文字、准星和仪表就不会进入快门采样。

## 接入

以下代码插入已有的 3D 视图。每个视图使用一个独立的 `MotionBlur`。要求视图已启用原生 [TAA](taa.md) 或 [TSR](tsr.md)，包括 TSR 的 `native` 模式。

```ts
import { MotionBlur } from "@crystal/view/motion";
import { motionOperations } from "@crystal/view/motion/agent";

const blur = new MotionBlur(engine.surface.device, {
  memory: engine.resources,
  mode: "half",
  shutter: 0.34,
  maxRadius: 12,
  targetFps: 60,
  samples: 9,
});
const detach = blur.attach(view);
engine.use({
  name: "camera.motion",
  systems: [],
  operations: motionOperations(blur, "stage.motion"),
  dispose() {
    detach();
    blur.destroy();
  },
});
```

`attach` 将 `Motion blur` 放在时域解析写出 `resolved` 之后，把下游读依赖改为 `blurred`。实际写回的是全尺寸 `ctx.display`，调色、自动曝光和辉光接着读取结果。时域颜色历史不含动模。重复挂载会报错，`detach()` 恢复原图并释放中间纹理，`destroy()` 自动卸载。单独使用低层渲染器时，先解析时域颜色，再调用 `blur.render(encoder, display, renderer.temporalInputs(), { dt })`。同一实例每次提交只能编码一次。

- 使用秒表示连续的渲染时间。固定步录像按实际相邻时间工作，暂停中的 `engine.step(1)` 同样产生运动。若物体按前一固定步到当前步插值，传入 `Math.max(0, frame.time + (alpha - 1) / engine.hz)`，录制时取 `alpha = 1`。高刷新率下也应使用与变换一致的连续时间。
- 给移动实例稳定的 `motionId`。切镜、瞬移、重开及同一时间修改场景时传入 `resetHistory: true`。首帧、尺寸或图版本改变、历史失效、时间倒退与超过 125 毫秒的跳时均不采集模糊。
- `attach` 遇到相同时间戳、相机矩阵、预曝光及同组输入纹理时，重复截图仅重新合成已保存的层。时域解析本身仍会采样新的抖动相位。低层 `render` 的 `dt: 0` 始终跳过。若宿主在相同时间更换物体或原地更新遮罩，需明确重置历史。
- 可为 `view.render` 或低层 `render` 传入 `reactive`。它是与速度纹理等大的单采样 `r8unorm` 遮罩，1 表示保护，0 表示允许模糊。半透明批次仅写颜色，玻璃本身没有独立速度，遮罩可保护这些区域。没有可靠速度的粒子也可放到动模之后绘制。

## 调整与诊断

`blur.configure(patch)` 只修改提供的字段，参数通过校验后生效。`blur.configure({ mode: "off" })` 或 `shutter: 0` 立即停用、释放中间资源。改回非零快门和启用模式即可继续。无需启用运动模糊时可以直接省去整个模块。

| 设置        | 默认   | 范围和含义                                                      |
| ----------- | ------ | --------------------------------------------------------------- |
| `mode`      | `half` | `half` 每轴半尺寸，`full` 逐显示像素，`off` 关闭                |
| `shutter`   | 0.34   | 0 到 1，快门开启时间占目标帧间隔的比例                          |
| `maxRadius` | 12     | 1 到 16，快门中心到任一端的最大显示像素数                       |
| `targetFps` | 60     | 0 到 240 的整数。0 跟随实际帧率，正值补偿帧间隔，补偿倍数上限 4 |
| `samples`   | 9      | 5 到 25 的奇数，包含中心的最大采样数。短向量自动减少采样        |

可选的 `@crystal/view/motion/agent` 默认使用 `motion` 前缀。示例中用了 `stage.motion`。

| 操作                  | 权限    | 直接调用                  | 结果                                                                                                      |
| --------------------- | ------- | ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `stage.motion.stats`  | `read`  | `blur.inspect()`          | 设置、输入与图层尺寸、显存、快门系数、有效帧计数、失效或复用状态                                          |
| `stage.motion.sample` | `debug` | `await blur.sample(x, y)` | 按显示像素取所在模糊层纹素的非预乘 HDR 与覆盖率。新帧速度纹理可复制时还返回向前帧的显示像素位移及单侧半径 |
| `stage.motion.set`    | `write` | `blur.configure(patch)`   | 校验后更新设置并返回结果                                                                                  |

原点在左上，屏幕向右、向下为正。半分辨率诊断取上采样前的纹素。邻近移动前景可能覆盖本身速度为零的背景像素。仅在提交后调用采样，复用层不报告本次重绘的速度。普通帧没有 CPU 读回。托管提交中止会回滚计数、拒绝读取失效层。

## 采样策略与限制

[渲染器的运动向量](../packages/render/renderer/src/materials/shaders.ts) 是去抖动的当前像素到上帧对应位置的位移，格式为 `rg16float`。与 [TSR 重建](../packages/screen/taa/src/reconstruct.ts) 相同，先按显示尺寸到渲染尺寸的比例定位，加上当前抖动采样深度与速度，再把位移按两轴分别换算回显示像素。相机移动、物体刚体变换及天空方向变化都由该速度缓冲提供。静态表面不需要额外的相机位移项。

1. 参考 [McGuire 等人的分块重建滤波](https://casual-effects.com/research/McGuire2012Blur/McGuire12Blur.pdf#page=4)，对 16×16 个速度像素归约出最长的完整向量。每组相邻输出共享一组 3×3 邻域候选。只在邻近物体可能划过静止背景时借用候选方向。
2. 参考 [Guertin 等人对不同运动方向和细轮廓的分析](https://casual-effects.com/research/Guertin2013MotionBlurReport/Guertin2013MotionBlur-small.pdf#page=3)，优先沿当前像素速度双向分层采样。根据相对深度、方向、投影覆盖及路径间距加权。相机跟随的静止前景不会从后方高速路面取色。只有来自更近表面且运动路径可达的颜色才会向静止背景扩散。
3. 通过 [WGSL 的 textureGather](https://www.w3.org/TR/WGSL/#texturegather) 检查四邻域深度，跨边缘时使用点采样。按反向 Z 规则直接比较原始 `depth32float`，数值越大越近。块级候选用四次方根编码接近程度，避免极远距离写入半精度时过早下溢。最终半分辨率层依深度加权放大，合成保留原 HDR 的 Alpha。

实时路径每像素只能表达一个主要速度。[Epic 的说明](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-motion-blur)同样指出速度缓冲对交叉运动、阴影和反射的局限。这里也没有完整的隐藏背景，彼此遮挡的细物体、动画纹理或转速极高的轮辐仍可能欠模糊。快门按[目标帧率](https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-effects-in-unreal-engine)补偿，遇到大幅跳转需要宿主主动标记。

## 预算和验证

`motionSize(displayW, displayH, inputW, inputH, mode)` 计算模糊层、候选纹理与参数缓冲的字节数。2560×1440 原生输入下，半尺寸约占 7.14 MiB 显存，全尺寸约占 28.23 MiB 显存，另有 128 字节 CPU 数组。按需采样会短时申请每侧 8 或 12 字节。切换尺寸先申请新布局，预算不足时保留旧布局并拒绝本帧，可降低质量或关闭。已提交的分配在 GPU 队列完成后退还预算。

运行 `node --conditions=crystal --test 'packages/render/view/test/motion/*.test.ts'` 验证设置、计时与尺寸，`pnpm test:gpu` 验证原生 TAA 和 TSR、双向深度、HDR 像素、透明遮罩、帧中止、预算、重配置、卸载与授权。速度诊断以及计时可用 `trace.frame` 的 `Motion tiles`、`Motion gather`、`Motion composite` 三条 GPU 记录。
