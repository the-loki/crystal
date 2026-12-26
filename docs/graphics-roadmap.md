# WebGPU 图形路线

这是[整体规划](roadmap.md)中的图形部分。Crystal 的基线是[计算剔除、间接绘制与前向着色](renderer.md)。移动设备和简单 2D 游戏可以不加载下列 3D 扩展。这里的成本是为 Crystal 设计的资源载荷估算，具体实现与测量结果见[验收清单](acceptance.md)。

## 依赖关系

```mermaid
flowchart TD
  ECS[同一模拟步的快照] --> C[GPU 视锥剔除和间接参数]
  C --> B[可选的当帧遮挡物深度]
  B --> HZ[遮挡物最远深度层级]
  HZ --> OQ[保守遮挡测试]
  OQ --> F
  C --> D[按需深度预通道]
  C --> S[常规或虚拟阴影]
  D --> Z[深度层级 Hi-Z]
  D --> N[法线和运动向量]
  N --> AO[屏幕空间环境光遮蔽]
  Z --> AO
  Z --> G[视锥网格灯光列表]
  C --> F[前向不透明着色]
  VT[虚拟纹理和光照贴图] --> F
  G --> F
  S --> F
  AO --> F
  F --> R[反射和水面合成]
  Z --> R
  R --> V[大气与体积雾]
  G --> V
  V --> P[透明物体与粒子]
  P --> T[可选时域重建]
  N --> T
  T --> H[场景线性辉光与曝光]
  H --> O[色调映射与显示转换]
  O --> UI[原生分辨率 UI]
```

这是带可选路径的目标图。关闭某项后，下游直接读取上一个有效结果。跨帧历史用外部资源导入，避免在单帧依赖中产生环。普通前向绘制可以直接显示。需要高动态范围的路径把色调映射延后到场景合成完成时。所有索引、页表和深度都要有上限、销毁路径和可查询的占用。

## 第一阶段，提升大场景与夜景的表现

| 能力与研究依据                                                                                                                                                                                                                     | 选择和代价                                                                                                      | 验证                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [视锥网格多光源](https://dev.epicgames.com/documentation/en-us/unreal-engine/forward-shading-renderer-in-unreal-engine)                                                                                                            | 先支持点光、聚光和一盏投影日光。计算着色器将灯光分配到屏幕瓦片，重叠高时再按深度分层。与现有前向材质共用 BRDF。 | 用小场景的逐灯求和结果对照。暴露每格峰值、溢出和剔除数。无局部灯时跳过预处理。 |
| [遮挡剔除](https://dev.epicgames.com/documentation/en-us/unreal-engine/visibility-and-occlusion-culling-in-unreal-engine)                                                                                                          | [当帧遮挡物](renderer.md#分层深度遮挡剔除)按区域取最远深度，扩张投影范围并保留跨近裁面和不确定的实例。          | 快速转向、开门、遮挡物移开和多重采样时，与关闭剔除的基准图比较，防止漏画。     |
| [虚拟阴影](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine)与[虚拟纹理](https://dev.epicgames.com/documentation/en-us/unreal-engine/streaming-virtual-texturing-in-unreal-engine) | 使用[同一种页表](pages.md)和不同的物理页池。深度与色彩有独立失效规则。增量上传和重绘按帧限额。                  | 特写、长距离拉远、移除投影物和低显存，核对回退、驻留、更新和接缝。             |
| [分层材质](https://dev.epicgames.com/documentation/en-us/unreal-engine/substrate-materials-in-unreal-engine)与[贴花](https://dev.epicgames.com/documentation/en-us/unreal-engine/decals-in-unreal-engine)                          | 在可替换的 WGSL 表面函数上支持法线、清漆、湿润、遮罩和少量混合层。先支持网格贴花，大量投影贴花再考虑额外缓冲。  | 检查切线、镜像、粗糙度端点和能量。未使用的材质变体不编译。                     |

## 第二阶段，共用深度、光照和历史

| 能力与研究依据                                                                                                                                                                                                                                                                                                                                       | 依赖与限制                                                                                                      | 验证                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [环境光遮蔽和接触细节](https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-effects-in-unreal-engine)                                                                                                                                                                                                                            | 依据深度与法线做半分辨率遮蔽和双边升采样，仅作用于间接光。接触阴影复用深度，限制追踪步数。                      | 接触处变暗，直接受光面、物体轮廓与天空无黑边。                          |
| [反射](https://dev.epicgames.com/documentation/en-us/unreal-engine/reflections-environment-in-unreal-engine)、[平面反射](https://dev.epicgames.com/documentation/en-us/unreal-engine/planar-reflections-in-unreal-engine)和[单层水面](https://dev.epicgames.com/documentation/en-us/unreal-engine/single-layer-water-shading-model-in-unreal-engine) | 近景湖面优先用裁剪的镜像视图。局部反射用 SSR，屏幕外回退环境探针。折射读取已完成的不透明颜色和深度。            | 屏幕边缘平滑衰减，无同纹理读写冲突。探针更新分摊到多帧。                |
| [体积雾](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-fog-in-unreal-engine)、[体积云](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-cloud-component-in-unreal-engine)                                                                                                                             | 低分辨率视锥体积网格复用灯光列表，先积分雾的散射和透射。云使用独立低分辨率步进。保留高度雾与程序化天空。        | 相机切换、闪灯及快速运动时检查拖影，记录积分步数和临时体积大小。        |
| [体积光照贴图](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-lightmaps-in-unreal-engine)                                                                                                                                                                                                                                    | 在静态烘焙之上为移动角色增加稀疏探针，以空间分区加载。先测量墙面漏光和插值误差。                                | 动态物体经过室内外边界时连续受光，缓存丢失有低阶环境光。                |
| [时域抗锯齿与超分](https://dev.epicgames.com/documentation/en-us/unreal-engine/anti-aliasing-and-upscaling-in-unreal-engine)                                                                                                                                                                                                                         | 跟踪上一帧视图与模型变换，输出速度、深度和响应遮罩。历史颜色按视图隔离。与[原生接口](temporal.md)共用输入约定。 | 切镜、变分辨率和遮挡揭露时拒绝失效历史。文字与 HUD 不进入时域积累。     |
| [HDR](https://dev.epicgames.com/documentation/en-us/unreal-engine/high-dynamic-range-display-output-in-unreal-engine)与[曝光](https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-exposure-in-unreal-engine)                                                                                                                            | 内部场景使用线性浮点，亮度直方图控制曝光变化率，辉光先于显示转换。HDR 显示输出需独立检测，SDR 始终可用。        | 超过 1 的辐亮度能进入辉光。锁定曝光可重复截图，线性与 sRGB 只转换一次。 |

## 单张缓冲的成本示例

以 1920 × 1080、单采样、1 MiB = 1,048,576 字节计算。分辨率降低一半指宽高分别减半。这里只计算载荷，不含对齐、交换链、驱动元数据与其他通道的峰值。

| 组成                               | 载荷           | 预算策略                                               |
| ---------------------------------- | -------------- | ------------------------------------------------------ |
| 全尺寸 RGBA16F 场景色              | 15.82 MiB      | 仅高动态范围路径启用。保留双历史另需 31.64 MiB。       |
| 全尺寸 D32、RG16F 速度、RGBA8 法线 | 每张 7.91 MiB  | 仅在消费者存在时生成。四倍 MSAA 的同尺寸附件按四倍计。 |
| 全尺寸 R32F 和完整深度 mip 链      | 约 10.55 MiB   | 省略第零层并直接读取已有深度，可省 7.91 MiB。          |
| 半分辨率 R8 遮蔽、RGBA16F 反射     | 0.49、3.96 MiB | 复用不重叠的暂存区，限制追踪距离。                     |
| 160 × 90 × 64 的 RGBA16F 雾场      | 7.03 MiB       | 把纵深切片数作为质量参数。重投影另计历史。             |
| 256 页、每页 128 × 128 的 D32 深度 | 16 MiB         | 边界、页表和读回另计。槽位置换不减少已分配容量。       |

每个新增通道需要可复现的开关对照、预算不足时的降级、资源释放测试和智能体查询入口。先测量常见瓶颈，再决定哪些预通道值得在目标设备默认开启。
