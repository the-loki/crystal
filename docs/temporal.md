# 原生时域超分接入

`@crystal/temporal` 负责设备选择、输入校验、参数换算和按视图跟踪历史。它需要应用提供 D3D12 或 Vulkan 宿主，仓库没有打包厂商运行时。浏览器的 [WebGPU 纹理接口](https://www.w3.org/TR/webgpu/#gputexture)没有原生纹理句柄和指令列表导出入口。`selectTemporal({ api: "webgpu" }, ["dlss", "xess", "fsr"])` 会返回 `available: false`，浏览器可以直接使用[空间缩放和后处理](post.md)。

## 选择与调用

原生宿主按实际设备探测可用后端、运行时版本、质量模式与输入输出尺寸，并填充 `NativeDevice.providers`。失败时记录 `{ supported: false, reason }`，成功时填写 `{ supported: true, version, modes: [{ quality, render, output }] }`。只列出已核验的组合，分辨率按像素填写。不要从显卡名称或固定倍率推断支持。

```ts
import { selectTemporal, TemporalSession } from "@crystal/temporal";
import type { NativeDevice, NativeHost, TemporalFrame } from "@crystal/temporal";

function renderViews(device: NativeDevice, host: NativeHost, frames: Iterable<TemporalFrame>) {
  const choice = selectTemporal(device, ["dlss", "xess", "fsr"]);
  if (!choice.available) return choice.reasons;
  const session = new TemporalSession(choice, host);
  try {
    for (const frame of frames) session.run(frame);
  } finally {
    session.destroy();
  }
}
```

`selectTemporal` 按传入顺序返回首个包含有效模式的结果。游戏应在渲染前选定其中一个 `choice.modes`，据此构造资源并设置抖动。只需离线校验单帧时，`prepareTemporal(choice, frame)` 返回首帧参数包，始终重置历史。连续渲染要为同一设备和后端保留会话。

## 输入约定

`TemporalFrame` 在色调映射和 UI 合成之前提交。浏览器可用[渲染器的运动向量选项](renderer.md#单采样深度与运动向量)配合[线性 HDR 场景](post.md#线性-hdr)，在同一帧取得 WebGPU 格式的颜色、深度与速度，验证下表的像素约定。传给 `renderer.render` 的组合矩阵应使用未抖动的相机和投影。原生接入仍需独立提供视图及投影矩阵、资源状态、同步点和可供 SDK 使用的原生对象，浏览器的 `GPUTexture` 无法直接提交给 `TemporalSession`。

| 字段                       | 约定                                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `view`、`index`、`quality` | 稳定视图 ID、各视图单调递增的非负整数帧号、宿主探测的质量名                                                                    |
| `command`                  | 设备 ID、命令列表 ID、生产者完成点 `inputsReady` 和不同的输出完成点 `outputReady`                                              |
| `color`、`output`          | 渲染和显示分辨率的 `rgba16float`，`colorSpace: "linear-scRGB"`，单采样                                                         |
| `depth`、`motion`          | 渲染尺寸的 `depth32float` 设备深度与 `rg16float` 像素位移。当前到前帧，向右向下为正，合并相机与物体运动，去掉抖动差，不扩张    |
| `camera`                   | 右手坐标系，向前为 −Z，米制，未抖动的列主序 4×4 视图及投影矩阵，有限透视近远面，垂直视场角为弧度，`invertedDepth` 标记反向深度 |
| `jitter`、`deltaMs`        | 各轴 ±0.5 以内的渲染像素投影抖动，帧间隔为正毫秒值。宿主保证实际渲染使用相同抖动，注意投影位移与样本位移符号相反               |
| `preExposure`、`exposure`  | 正预曝光乘数，以及可选的 1×1 `r32float` 曝光纹理。省略纹理时请求自动曝光                                                       |
| 历史遮罩                   | 仅 FSR 使用 `reactive` 和 `transparency`，仅 XeSS 使用 `responsive`。均为渲染尺寸的 `r8unorm`，XeSS 遮罩不抖动                 |

所有 `Texture` 都要有同一设备上的独立资源 ID 和实际 `state`。本包验证尺寸、格式、单采样、设备、标识、相机与运动约定，无法根据字符串确认原生内存别名、当前状态或像素内容。宿主须持有真实对象，确认访问权限、格式能力和同步点有效。共同约定取自 [AMD 输入与位移说明](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-upscaler/#providing-motion-vectors)、[Intel 抖动和 HDR 输入](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/doc/xess_sr_developer_guide_english.md#L265-L319)、[Intel 运动、深度与遮罩](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/doc/xess_sr_developer_guide_english.md#L367-L429)及 [Streamline 相机常量](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/include/sl_consts.h#L183-L241)。

## 三种参数映射

- **AMD FidelityFX FSR**。宿主查询[质量对应的输入尺寸、抖动周期和偏移](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/7539ae8b6568ad29ed78a753404351daf3b5cca7/Kits/FidelityFX/upscalers/include/ffx_upscale.h#L122-L150)，按[上下文标志](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/7539ae8b6568ad29ed78a753404351daf3b5cca7/Kits/FidelityFX/upscalers/include/ffx_upscale.h#L48-L59)启用 HDR、深度方向和曝光模式。使用当前渲染和显示尺寸创建上下文。`motionVectorScale = [1, 1]`，保留帧间隔毫秒值、预曝光、抖动及弧度视场角，`viewSpaceToMetersFactor = 1`。`transparency` 对应 `transparencyAndComposition`，重置写入 `reset`。[派发结构](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/7539ae8b6568ad29ed78a753404351daf3b5cca7/Kits/FidelityFX/upscalers/include/ffx_upscale.h#L77-L112)列出资源和命令列表。反向深度时按 [AMD 接入示例](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-interpolation/#dispatch-upscaling)交换近远参数并开启反向标志，[FSR 3 实现](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/7539ae8b6568ad29ed78a753404351daf3b5cca7/Kits/FidelityFX/upscalers/fsr3/internal/ffx_fsr3upscaler.cpp#L723-L756)先取最小、最大值再按标志选择顺序。当前契约只接受有限远面。
- **NVIDIA DLSS Super Resolution**。调用 [slIsFeatureSupported 和 slDLSSGetOptimalSettings](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuideDLSS.md#L72-L126)，按[标签指南](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuideDLSS.md#L128-L158)绑定颜色、深度、运动与可选曝光，使用 [HDR 与预曝光选项](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/include/sl_dlss.h#L72-L99)。`mvecScale = [1 / 渲染宽, 1 / 渲染高]`。宿主把 `view` 映射到 viewport，把引擎帧号映射到帧令牌，设置常量、标签和执行时一致，并在执行后[恢复命令状态](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuideDLSS.md#L206-L253)。`reset` 写入 `sl::Constants::reset`。从上次成功的未抖动矩阵计算 `clipToPrevClip = previousVP × inverse(currentVP)`，重置时为单位阵。`prevClipToClip` 为其逆。按 [Streamline 的行向量约定](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/include/sl_matrix_helpers.h#L178-L214)，列向量矩阵按列展开已等于其转置按行展开的字节顺序，避免二次转置。
- **Intel XeSS-SR**。宿主创建上下文并核对[驱动支持](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/inc/xess/xess.h#L364-L372)及 [xessGetOptimalInputResolution 返回的范围和宽高比](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/inc/xess/xess.h#L245-L263)。采用[低分辨率运动和反向深度、曝光、遮罩标志](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/inc/xess/xess.h#L100-L118)，速度倍率为 1，像素抖动直接写入两轴，重置写入 [resetHistory](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/inc/xess/xess_d3d12.h#L24-L61)。通过 [xessSetExposureMultiplier](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/doc/xess_sr_developer_guide_english.md#L321-L362)传入预曝光倒数。宿主负责[输入输出同步](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/doc/xess_sr_developer_guide_english.md#L446-L462)，D3D12 用 NON_PIXEL_SHADER_RESOURCE 与 UNORDERED_ACCESS，Vulkan 用 SHADER_READ_ONLY_OPTIMAL 与 GENERAL，并设置计算阶段输入读、输出读写屏障。

## 生命周期与验收

`NativeHost.open` 按视图创建独立上下文。回调同步录制命令，GPU 异步执行。宿主必须检查每个 SDK 返回值，失败时抛错。初始化失败由宿主清理部分创建的资源。

1. `acquire` 等待输入生产者，处理队列依赖，为 SDK 准备资源。Streamline 需要传入[真实资源状态与有效期](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuide.md#L889-L1027)，由它管理标签资源的转换。
2. `evaluate` 根据 `job.provider`、`job.frame`、`job.params` 和 `job.reset` 录制 SDK 工作。`publish` 恢复命令状态并安排输出完成信号。成功后会话才更新该视图的历史。
3. 任一录制步骤抛错时 `cancel` 丢弃未发布的命令并恢复状态。宿主须保证抛错前没有不可撤销的提交，或自行等待已提交的失败工作。`retire(after)` 把旧上下文排入回收，等待最近成功帧的输出完成点，`undefined` 表示没有成功帧。之后再用该视图会重新初始化。
4. 同视图重复或倒序帧会被拒绝。首帧、跳帧、显式 `reset: true` 会清空历史。质量、尺寸、曝光模式、深度方向或 XeSS 遮罩开关改变时重建上下文。`release(view)` 释放单个视图，`destroy()` 释放整组。设备丢失后由宿主清理设备相关对象，并重新探测。切换时注意 [DLSS 释放前完成已提交工作](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuideDLSS.md#L270-L288)和 XeSS 的 [D3D12](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/doc/xess_sr_developer_guide_english.md#L605-L609)、[Vulkan](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/doc/xess_sr_developer_guide_english.md#L785-L789) 重初始化要求。

`pnpm test` 使用记录调用的宿主验证参数、视图隔离、相机矩阵、失败路径和回收顺序。`pnpm test:gpu` 验证浏览器中实际写出的 HDR、深度与运动向量，以及独立后处理。原生接入还须在目标设备上运行 SDK 与图形调试层，逐帧检查静止细线、横移、移动物体、切镜、粒子遮罩和曝光突变，验证等待、设备重建及资源释放。仓库中的测试无法证明厂商 SDK 的画质或性能。
