# Crystal 能力规划

更新于 2026-12-27。[Wayfinder 地图](https://github.com/the-loki/crystal/issues/1)记录决策过程，[验收清单](acceptance.md)记录交付证据。下表按依赖列出候选能力。已合入的模块及复验入口见验收清单，厂商 SDK 仍需原生宿主验证。

图形扩展见[渲染依赖与按通道显存估算](graphics-roadmap.md)。各方向的来源和技术限制见[UE5 调研](https://github.com/the-loki/crystal/blob/b320c528e81b6d0e051fe2f36080242f1e0585b8/docs/research/ue5.md)。

## 已接入主线

[资源预算与淘汰](resources.md)、[虚拟纹理](virtual-texture.md)、[虚拟阴影](shadows.md)、[层级几何](streaming.md)、[资产缓存](assets.md)、[世界分区](partition.md)、[输入映射](input.md)、[动画](animation.md)、[程序音效](audio.md)与[帧追踪](engine.md#按帧检查性能)均有独立入口。当前可组合的[图形模块](graphics-roadmap.md#已接入的模块)包括时域超分辨率、物理天空、体积云、环境光、局部介质和自动曝光。[标准视图](view.md)支持启动前增删效果，统一使用反向 Z。[虚拟几何](virtual-geometry.md)、[大范围地形](clipmap.md)和[体积光照贴图](irradiance-volume.md)提供按需加载或固定工作集的实现。具体边界随模块记录。

## 选择依据

选择能让 2D、3D 或智能体复用的能力。玩法保持[一个 ECS 世界](adr/0002-ecs-gameplay.md)，外部输入经同一入口推进。呈现模块读取同一步的状态，渲染质量与缓存命中情况不得改变模拟结果。所有扩展沿用三个发现与调用入口。大型内容管线独立打包，基础场景无需承担额外着色器、Worker 或 WASM 成本。

### 优先做的基础能力

1. 让几何、纹理和阴影共用 [RAM 和 VRAM 预算](resources.md)。分清物理页池的固定容量、活跃映射的数量和传输暂存峰值。压力下先限制新请求，再退到常驻低分辨率内容。禁止把归还一个页槽计为销毁整张纹理。
2. 让浏览器反馈真正命中的页。纹理和阴影共享页编号、优先级、驻留与失效规则。生成像素和生成深度分别在各自的通道完成。世界分区只决定场景内容的存在范围，按屏幕误差和反馈细化的细节留给呈现模块。
3. 让智能体读到分配清单、页命中、回退原因、实际呈现的帧和当前系统状态。记录有界且保存在本地。通过权限限制写入、调试和截图，禁止把整份追踪数据附在每次调用中。

| 参考方向                                                                                                                                                                                                                                  | Crystal 的实施范围                                                                                  | 达标条件                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [虚拟纹理](https://dev.epicgames.com/documentation/en-us/unreal-engine/streaming-virtual-texturing-in-unreal-engine)与[显存池](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-texture-memory-pools-in-unreal-engine) | 有限物理层、页表、常驻根页、带边界的瓦片及异步反馈。先支持普通 RGBA 纹理。                          | 采样验证缺页回退、放大细化、跨页接缝和快速移动后的旧请求。限制上传页数和总字节。         |
| [虚拟阴影贴图](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine)                                                                                                                          | 从单个定向光开始。缓存可见区域的深度页。投影物变化使新旧包围范围失效，光源变换影响整张映射。        | 静态视图稳定后不重复绘制干净页。物体移走不留影，页不足时有低精度覆盖。记录每帧重画页数。 |
| [资产管理](https://dev.epicgames.com/documentation/en-us/unreal-engine/asset-management-in-unreal-engine)                                                                                                                                 | 按内容 ID 注册来源，合并并发加载、取消和失败重试。把临时解码与长期驻留分开计费。增加可选 GLB 导入。 | 同源只读一次，最后一个用者取消才中止。越界或不支持的资源明确报错且无泄漏。               |
| [性能分析](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-insights-in-unreal-engine)                                                                                                                                  | 按帧关联模拟、渲染图、页换入换出、物理等待和操作。固定大小的本地历史，按需查看。                    | 同一帧能从高耗时定位到系统或通道。无时间戳能力的设备明确区分 CPU 时间和 GPU 时间。       |

### 在上述基础上扩展场景与玩法

| 参考方向                                                                                                                                                                                                                                                                                                                                 | Crystal 的实施范围                                                                                                     | 达标条件                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [世界分区](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine)与[远景代理](https://dev.epicgames.com/documentation/en-us/unreal-engine/hierarchical-level-of-detail-in-unreal-engine)                                                                                                          | 多个加载源、独立内容层、预取圈、卸载滞回与常驻实体。分别决定预热和激活，激活前先准备碰撞。近景准备完成前保留远景代理。 | 传送、往返跨界和取消加载不重复创建实体，不出现空洞。卸载后可恢复玩法进度。 |
| [大世界坐标](https://dev.epicgames.com/documentation/en-us/unreal-engine/large-world-coordinates-in-unreal-engine-5)                                                                                                                                                                                                                     | CPU 使用分区和局部坐标。向 GPU 发送相机附近的小数值，与 Jolt 本地原点保持一致。                                        | 在远离原点的区域保留厘米级相对运动，换原点不产生速度突变。                 |
| [分区程序化生成](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-pcg-generation-modes-in-unreal-engine)与[运行时纹理](https://dev.epicgames.com/documentation/en-us/unreal-engine/runtime-virtual-texturing-in-unreal-engine)                                                                                          | 用世界种子和单元坐标确定植被、散布与地表混合。复用物理页缓存地形着色结果。                                             | 改变加载顺序不改变对象分布，边界不重叠。一次地表编辑只重算相关区域。       |
| [输入映射](https://dev.epicgames.com/documentation/en-us/unreal-engine/enhanced-input-in-unreal-engine)                                                                                                                                                                                                                                  | 上下文优先级、可改键动作、死区和按住触发。键鼠、手柄、触屏和智能体产生统一动作。                                       | 切换菜单时正确释放按住的动作，相同动作序列的模拟重放结果相同。             |
| [状态层级](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine)、[标签](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-tags-in-unreal-engine)与[技能](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-ability-system-for-unreal-engine) | 状态、资源值与冷却放在组件里，系统负责转换和结算。已有事件携带激活、取消或失败原因。                                   | 同步冲突有明确次序，无重复扣费。智能体可解释某一动作为什么被拒绝。         |
| [动画混合](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-blueprints-in-unreal-engine)                                                                                                                                                                                                                            | 基于资源导入、骨骼姿势与 ECS 的关键帧、混合和动画事件，按需加入 GPU 蒙皮。                                             | 变速、跳转与循环有定义好的事件顺序，跨帧混合不抖动。                       |
| [粒子质量分档](https://dev.epicgames.com/documentation/en-us/unreal-engine/scalability-and-best-practices-for-niagara)与[动态分辨率](https://dev.epicgames.com/documentation/en-us/unreal-engine/dynamic-resolution-in-unreal-engine)                                                                                                    | 独立调节粒子上限、阴影页更新量与内部渲染分辨率。保留 UI 原始分辨率。                                                   | 帧耗时有滞回阈值，镜头切换避免剧烈振荡。分档不改变碰撞或任务结果。         |

### 有前提的长期项

- [虚拟几何](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine)已有[离线簇编译器](cluster-cuts.md)、[当帧遮挡和间接绘制](cluster-visibility.md)。现阶段保留原始边界，复杂断点可能限制简化率，未引入软件光栅器。
- [天空与大气](https://dev.epicgames.com/documentation/en-us/unreal-engine/sky-atmosphere-component-in-unreal-engine)已实现单次散射查找表和体积云。地面和体积雾可选用[云影](sky.md#云影)。已加入可选的多次散射、沙尘消光和分层积云自阴影。跨相机分区仍需单独评估。
- [时域重建](https://dev.epicgames.com/documentation/en-us/unreal-engine/temporal-super-resolution-in-unreal-engine)已有[浏览器实现](tsr.md)。仍需在[原生宿主](temporal.md)验证设备互操作、驱动支持、延迟与运动中的稳定性。
- [动态全局光照](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine)需要场景表示、遮挡查询与光照缓存。当前采用可验证的烘焙间接光。可按分区载入体积探针并用分区边界控制穿墙漏光，烘焙结果不会自动响应动态光源。
- 保留 Jolt 物理、TypeScript 模块和 ECS，避免引入并行的对象生命周期、另一套物理求解器和单独的玩法脚本虚拟机。完整编辑器、电影制作管线和厂商 SDK 分发不进默认运行时。

## 大型示例验收

[三款游戏的实机画面与输入](game-captures.md)覆盖竞速、战斗和飞行。第三个原创可玩场景[日冕荒原](../examples/heliograph/README.md)已有六站主线、八项自由飞行委托、全域巡览和三段可选回放。驾驶无人科考飞行器飞越 32 × 32 公里的荒原。可飞范围与外围背景分开计算，覆盖峡谷、盐湖、矿区、山脊和太阳观测站。地貌分区与任务、交互、天气和声音联动。逐轮保留[近地特写与飞行画面](../examples/heliograph/README.md#画面迭代记录)、[2K 录像](recording.md#试玩录像)和[实战窗口的资源开销](profiling.md)。按实际运行路径区分游戏内使用、可选调试模式与仅原生主机能提供的能力。
