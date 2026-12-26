# WebGPU 能承载哪些现代渲染能力与原生超分输入

[Crystal 研究议题](https://github.com/the-loki/crystal/issues/2) · 2026-12-26 · 标准、引擎源码与 SDK 接口核查。以下实现与验收均为建议，未跑设备基准，也未加载厂商运行库。

**建议先交付一条可读回验证的路径。** 引擎编排渲染图，计算着色器剔除实例，间接绘制输出前向着色结果。虚拟几何、间接光、时域重建分别验收。浏览器只公开标准 WebGPU 能力，原生宿主按设备单独启用厂商超分。

## 帧内调度与 GPU 驱动绘制

1. **图的输入是资源读写和外部输出。** 建议每次写入产生新版本，以呈现、读回、历史写入等为根保留依赖，拒绝缺少生产者和环，稳定拓扑排序。只给生命周期不重叠且描述符兼容的瞬时资源复用实物。外部纹理、跨帧历史不进瞬时池。[Filament 的编译和执行](https://github.com/google/filament/blob/e617d5e7de692885c60b940c521f4a9c4eb25e39/filament/src/fg/FrameGraph.cpp#L144-L297)展示了裁去无用节点、记录首次和末次使用的做法。
2. **图的合法性还取决于实际绑定。** 每个 compute dispatch 单独构成使用范围，整个 render pass 共享一个范围，后者连设置过的绑定也计入。不能在同一范围把同一缓冲当作可写存储和间接输入，分割字节区间也无法绕过整缓冲的检查。让计算写入和绘制读取顺序编码，采样刚写完的颜色附件时另开 pass。[WebGPU 使用范围](https://www.w3.org/TR/webgpu/#usage-scope)与[用途兼容性](https://www.w3.org/TR/webgpu/#compatible-usage-list)。
3. **每个网格和材质批次预录一次间接绘制。** 参数缓冲声明 `STORAGE | INDIRECT | COPY_DST`，固定顶点数或索引数，帧首用 [clearBuffer](https://www.w3.org/TR/webgpu/#dom-gpucommandencoder-clearbuffer) 只清第二个 32 位字。计算阶段对可见包围体用 [atomicAdd](https://www.w3.org/TR/WGSL/#atomic-add) 取得槽号并写实例 ID，顶点阶段用 [instance_index](https://www.w3.org/TR/WGSL/#instance-index-builtin-value) 查表。批次有独立基址。若候选数可能超过槽数，另设计数器，分次 dispatch 截断成合法绘制数并报告溢出。[WGSL 同步内建函数](https://www.w3.org/TR/WGSL/#sync-builtin-functions)不能代替跨工作组的阶段边界。
4. **首实例固定为零。** [drawIndirect](https://www.w3.org/TR/webgpu/#dom-gpurendercommandsmixin-drawindirect) 依次读 `vertexCount, instanceCount, firstVertex, firstInstance`，共 16 字节。[drawIndexedIndirect](https://www.w3.org/TR/webgpu/#dom-gpurendercommandsmixin-drawindexedindirect) 读 `indexCount, instanceCount, firstIndex, baseVertex, firstInstance`，共 20 字节。只有 `baseVertex` 是有符号数，偏移需 4 字节对齐。未启用 `indirect-first-instance` 时非零首实例令该次绘制跳过。[标准绘制接口](https://www.w3.org/TR/webgpu/#gpurendercommandsmixin)没有按 GPU 计数批量提交多次绘制的命令。空批次可写零实例，CPU 编码开销仍随批次数增长。
5. **预算看实际设备。** [Core 默认限额](https://www.w3.org/TR/webgpu/#limits)包括单缓冲 256 MiB、单存储绑定 128 MiB、每维最多 65,535 个工作组、每组最多 256 次调用、颜色附件合计每样本 32 字节。绑定上限和设备可用内存是不同指标。按 [requestDevice](https://www.w3.org/TR/webgpu/#dom-gpuadapter-requestdevice) 协商，再按设备限额拆批。兼容模式可能没有顶点阶段存储缓冲额度，此时可改用计算生成的实例顶点缓冲。

## 几何、材质与光照

| 能力 | 可落地方案和边界 |
| --- | --- |
| 虚拟几何 | [Epic 的说明](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine)包含簇层次、按视图换级、边界无缝和按需流入。[meshoptimizer 的示例](https://github.com/zeux/meshoptimizer/blob/67a14bf4845963b35b67f857234ab3baf62260d9/demo/clusterlod.h#L103-L151)以组误差选择层级。建议离线分簇并保存组边界、包围球与误差，运行时按投影误差选择。近似像素误差可取世界误差乘以半屏高度，再除以最近距离与半垂直视角正切的乘积，距离至少取近裁面。非均匀缩放须保守放大误差。 |
| 分页 | [WebGPU 接口清单](https://www.w3.org/TR/webgpu/#idl-index)没有通用稀疏内存映射。建议常驻粗层，维护页号到槽号与代次的表，去重缺页反馈，限制每帧上传字节数。相关组整套子页到齐且边界兼容才能替换父组。未到、损坏或过期时继续绘父组。待在途引用完成再复用槽位。只在全驻留缓冲里切 LOD 不能证明按需分页。 |
| 光栅化 | [WGSL 的阶段](https://www.w3.org/TR/WGSL/#shader-stages)是顶点、片元和计算。[Bevy 的 meshlet 实现](https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/crates/bevy_pbr/src/meshlet/mod.rs#L78-L127)依赖纹理 64 位原子等扩展并限定后端。建议用计算选择簇后生成索引，交给硬件光栅化。单独测其相对常规实例化的开销。 |
| 材质 | 按 [glTF 金属度与粗糙度](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#metallic-roughness-material)解码底色 RGB 为 sRGB，透明度线性，G 为线性粗糙度、B 为线性金属度。可用 [GGX 与漫反射参考公式](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#appendix-b-brdf-implementation)做前向着色。[透明模式](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#alpha-coverage)区分不透明、裁剪和混合，混合批次单独排序。按[纹理能力表](https://www.w3.org/TR/webgpu/#texture-format-caps)检查采样、混合及存储用途。 |
| 全局光照 | [环境贴图](https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/crates/bevy_pbr/src/light_probe/environment_map.rs#L1-L35)可给出远场漫反射和镜面反射，室内不能仅靠全局环境贴图抑制漏光。可进一步烘焙静态场景反弹光，移动对象在[辐照度体积](https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/crates/bevy_pbr/src/light_probe/irradiance_volume.rs#L1-L31)内插值。固定环境项、屏幕空间遮蔽与动态多次反弹应分别标注。[RTXGI 的 DDGI](https://github.com/NVIDIAGameWorks/RTXGI-DDGI)结合探针和光线追踪。标准 [WebGPU 接口](https://www.w3.org/TR/webgpu/#idl-index)未公开硬件光追查询，若改用计算遍历自建加速结构，需另测更新成本与失真。 |

## 原生时域超分的边界

浏览器的 [GPUTexture](https://www.w3.org/TR/webgpu/#gputexture) 与 [命令接口](https://www.w3.org/TR/webgpu/#idl-index)没有导出原生纹理指针和原生命令列表的标准入口。以下只讨论超分，不含插帧。推荐在场景线性颜色完成后、色调映射和 UI 之前重建。设备能力探测失败、缺资源或无法同步时保持普通 WebGPU 渲染并返回原因。

**建议的公共输入。** 每个视图独立维护帧号、输入有效矩形、输出尺寸、单采样线性颜色、设备深度及反向 Z 标记、渲染分辨率 RG16F 运动、像素抖动、无抖动的前后帧视图和投影、近远平面、垂直视角、曝光模式、帧间隔毫秒与历史重置。运动约定为左上原点、向右向下为正，前帧像素位置减当前帧像素位置，包含相机与物体运动并排除抖动。切镜、首次使用和不兼容的尺寸或模式改变时重置。各适配器负责比例、坐标、矩阵布局与可选遮罩的转换。

| 原生路径 | 输入与同步责任 |
| --- | --- |
| AMD FSR | [FidelityFX 超分头文件](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/7539ae8b6568ad29ed78a753404351daf3b5cca7/Kits/FidelityFX/upscalers/include/ffx_upscale.h#L86-L112)定义颜色、深度、运动、输出、相机、预曝光和时间。已是渲染像素的运动比例取 (1, 1)。可附 1×1 曝光、反应遮罩和透明合成遮罩。按[运动约定](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-upscaler/#providing-motion-vectors)处理方向，照[FSR 3.1 调度示例](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-interpolation/#dispatch-upscaling)传原生命令列表及包装资源时的实际状态。 |
| NVIDIA DLSS SR | [Streamline 指南](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuideDLSS.md#L128-L155)要求标记输入、输出、深度和运动。渲染像素运动比例取 (1/W, 1/H)。[公共常量](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuide.md#L1156-L1216)使用无抖动行主序矩阵，抖动单独传。[资源标签](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuide.md#L892-L1027)须给出真实状态和生命周期，Streamline 管理已标记资源的状态转换。各调用的帧和视图一致，[执行后宿主恢复命令列表状态](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuideDLSS.md#L206-L253)。 |
| Intel XeSS-SR | [Intel 指南](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/doc/xess_sr_developer_guide_english.md#L360-L407)要求运动从当前指向上一帧、排除抖动。低分辨率运动需深度，高分辨率运动须预先膨胀。[资源状态约定](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/doc/xess_sr_developer_guide_english.md#L446-L462)要求 D3D12 输入为 `NON_PIXEL_SHADER_RESOURCE`、输出为 `UNORDERED_ACCESS`，Vulkan 输入为 `SHADER_READ_ONLY_OPTIMAL`、输出为 `GENERAL`。输入和输出的内存同步由应用负责。 |

**建议宿主独占原生交接。** 核对设备、格式、有效区域、版本和资源使用权。等生产者写入可见后执行 SDK，完成后再允许下游采样。跨队列使用原生同步对象，在最后一次使用完成后才能回收资源和历史上下文。首版优先单队列。[XeSS 资源同步](https://github.com/intel/xess/blob/de0fb9c1c510661c571164e1418ceca8101dab69/doc/xess_sr_developer_guide_english.md#L446-L462)和 [DLSS 释放示例](https://github.com/NVIDIA-RTX/Streamline/blob/625db07d4bca5abc67d781c42af7e7fb0761f1b6/docs/ProgrammingGuideDLSS.md#L270-L285)说明仅记录命令无法证明 GPU 已完成。

## 建议的验收证据

- **图与剔除。** 用乱序依赖、缺少输入、重复生产、环、读回副作用验证编排。固定相机放置完全可见、完全不可见、跨裁面实例，在独立回读缓冲比对 GPU 可见 ID 集合、间接计数和最终像素。乱序压紧时比较集合。另测零实例、容量溢出、连续帧清零和未启用首实例特性。[WebGPU CTS](https://github.com/gpuweb/cts/blob/4bb3570b7ec5a0b76926627fd6ac1a07c437b718/src/webgpu/api/operation/rendering/indirect_draw.spec.ts#L130-L241)提供紧密布局和非零偏移测试参考。
- **分页与光照。** 强制两槽缓存、延迟和错序返回，检查父子覆盖、过期页、上传峰值与驻留字节。用黑暗室内、亮室外和跨区域移动物体检查探针漏光，改变光源以区分烘焙与动态结果。固定曝光检查金属球、粗糙球和裁剪叶片。
- **时域。** 棋盘向右平移 3 个输入像素，公共运动应为 (−3, 0)。静止场景仅改变抖动时应为零。再测切镜、遮挡暴露、透明粒子、动态尺寸和多视图。模拟宿主只能验证参数。每家都需在支持设备上运行真实 SDK，记录版本、原生验证层、资源状态、逐帧输出和回退原因。
- **测量。** 记录浏览器、适配器、分辨率、场景种子及预热帧数。逐项开关，对比相同画面的 CPU 提交耗时、批次数、可见数、上传字节、帧时间中位数与 P95。仅在启用 [timestamp-query](https://www.w3.org/TR/webgpu/#timestamp-query) 后报告 GPU 时长并说明[时间戳精度](https://www.w3.org/TR/webgpu/#abstract-opdef-current-queue-timestamp)。诊断用 [mapAsync](https://www.w3.org/TR/webgpu/#dom-gpubuffer-mapasync) 异步回读，避免每帧等待[整队列完成](https://www.w3.org/TR/webgpu/#dom-gpuqueue-onsubmittedworkdone)。采集 [WGSL 编译信息](https://www.w3.org/TR/webgpu/#dom-gpushadermodule-getcompilationinfo)、[验证错误](https://www.w3.org/TR/webgpu/#dom-gpudevice-pusherrorscope)与[设备丢失](https://www.w3.org/TR/webgpu/#dom-gpudevice-lost)。软件适配器可验证执行结果，硬件性能需另测。
