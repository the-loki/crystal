# 哪些 UE5 能力适合 Crystal 的 WebGPU 与 ECS 架构

优先检验三个具体问题。传送落脚前能否确认碰撞已就绪，静止画面能否复用纹理与阴影页，玩家和 Agent 能否重现同一次操作产生的事件。建议先做可独立装卸的世界分区、纹理与阴影分页、按模拟步追踪，再按游戏场景加入输入动作、能力与动画。以下优先级和接口均为建议，未实现的功能不计入现有能力。

[UE5 首发说明](https://www.unrealengine.com/en-US/blog/unreal-engine-5-is-now-available)把世界分区列为新系统。[UE 5.4 发布说明](https://www.unrealengine.com/en-US/blog/unreal-engine-5-4-is-now-available)记载动作匹配从试验阶段转为可用于生产。其他条目以 UE5 中可用的设计作参照，不推断它们首次引入的版本。本文只讨论可独立设计的行为、数据与验证方式。

## 现有边界

按 [Crystal 2c0554d](https://github.com/the-loki/crystal/tree/2c0554dfe36385dffe62333c27a22690ba89cd56) 核对。跨步的游戏状态由 ECS 组件持有，[调度器](../gameplay.md)在固定步中依次执行输入、更新、物理与后处理系统。[模块](../engine.md)可安装系统、绘制与操作，并负责清理。[几何流](../streaming.md)已有屏幕误差选页、祖先兜底与旧加载取消，处理的是单个模型的显示。[内存管理](../resources.md)限制已登记的 RAM 与估算显存，不涵盖驱动、JS 堆及外部库全部开销。

建议保留三种独立标识。逻辑实体有稳定内容 ID，跨区域重载时重新绑定当前 ECS 实体。渲染页持有资源句柄与代次。异步结果带请求代次，调试记录含模拟步号和显示帧号。即使某帧没画、画了多次或读回迟到，都不应额外创建角色或触发命中。

## 第一批建议

### 世界分区与内容生产

| 场景与一手依据 | Crystal 建议与依赖 | 最小验收 |
| --- | --- | --- |
| 传送、双玩家或过场镜头。[World Partition](https://dev.epicgames.com/documentation/unreal-engine/world-partition-in-unreal-engine) 的多个来源分别提出加载目标和优先级，可以预加载目的地。 | 在 XZ 上按格维护清单。每个来源给出位置、半径、优先级及 `loaded` 或 `active`。重叠时分别取最高目标状态、最高优先级。预热只持有资源，必要的资源和碰撞均就绪后，在模拟步边界激活。释放半径略大于加载半径，预取有独立并发上限。 | 玩家与传送目标重叠只加载一次。撤掉一个来源不误卸载。模拟乱序、取消、失败与重试，确认旧请求不能复活实体。预算不足时玩家保留在安全区。 |
| 夜市开关、节庆替换。[Data Layers](https://dev.epicgames.com/documentation/unreal-engine/world-partition-data-layers-in-unreal-engine) 会限制空间单元的状态，过多图层组合会增加流送单元。 | 首版为清单条目指定一个可选运行时层，用它限制空间目标。常驻条目忽略距离，仍遵从图层。跨格引用使用稳定 ID 和可缺失查询，避免硬引用递归拉起整片地图。 | 关市后玩家所在格仍在，摊位的碰撞、交互和灯光一同停用。再次开市恢复存档中已售物品状态。 |
| 城市天际线。[HLOD](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-hierarchical-level-of-detail-in-unreal-engine) 用合并、简化或手工代理显示已卸载区域的静态物件。 | 清单额外提供低成本代理。原型可用[几何合并](../geometry.md)烘焙同材质静态部件，保留远近两层切换时的资源预算。活动角色和触发器单独管理。 | 刻意延迟一个子页，保持代理覆盖。子页齐备同帧切换，无空洞或双重计分。测量三角形、批次、上传与驻留峰值。 |
| 树林、屋瓦与碎石。[PCG 分区生成](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-pcg-generation-modes-in-unreal-engine)允许不同尺度的网格，[与世界分区协作](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-pcg-with-world-partition-in-unreal-engine)可继承图层与 HLOD。 | 内容工具按世界种子、生成器版本、格坐标与规则 ID 派生随机流，树木与野草分级。边界多采一圈，按对象锚点归属唯一格。输出资源清单、实例及可选简化碰撞。 | 以相反顺序加载相邻格，生成 ID、坐标与数量一致。验证边界没有重复，删除过的物件回访后仍不存在。 |
| 远离原点的行走与跟随镜头。[Large World Coordinates](https://dev.epicgames.com/documentation/en-us/unreal-engine/large-world-coordinates-in-unreal-engine-5)使用双精度数据类型。 | Web 采用整数格加局部偏移，在 CPU 上先减相机原点，再写入[渲染器的 Float32 矩阵](../renderer.md)。物理区换原点需同步更新所有刚体、地形、粒子和历史。 | 在原点和十万米外复现相同小位移，比较屏幕坐标误差。跨格时检查阴影、速度与碰撞连续性。 |

**碰撞是开放世界激活的关键依赖。** 当前 [PhysicsCommand](../../packages/physics/src/types.ts) 支持冲量、速度、移动和传送，没有创建或删除刚体的命令。首个视觉原型可在固定碰撞范围内运行。要支持玩家进入动态加载区，建议让 Worker 在步边界原子提交静态碰撞批次并确认代次，失败保留旧碰撞。若用新世界替换旧世界，还需解决动态体速度、接触历史、时钟对齐和双份内存峰值。[物理模块](../physics.md)明确说明传送会清零速度，不宜用它单独迁移运动中的角色。

### 纹理与阴影

[Streaming Virtual Texturing](https://dev.epicgames.com/documentation/en-us/unreal-engine/streaming-virtual-texturing-in-unreal-engine)按 mip 切块并按可见性请求，反馈可能晚于首个需要该块的画面。[Virtual Shadow Maps](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine)跨帧缓存阴影页，光源、投影物的变化会引起失效，过大的物体包围盒会扩大重绘范围。下列方案共享内存统计与代次检查，分别维护各自的页表和失效规则。

| 页面类型 | 实现方案与限制 | 验收 |
| --- | --- | --- |
| 地形贴图、墙面壁画 | 提供离线 mip 金字塔、带边框瓦片、常驻粗页和有限物理槽。按估计可见范围预取，按需加低分辨率 GPU 反馈，去重后异步读回。页表记录当前槽与实际可用层级。替换槽之前先撤掉旧映射，请求过期时丢弃。 | 高速转身、远近切换、跨瓦片过滤均无黑块。压低预算到只能容纳父页，观察降级与恢复。上传、等待、命中和淘汰分别计数。 |
| 太阳投影 | 先做一盏平行光和固定页池。相机平移采用对齐光空间的嵌套范围。投影物移动时覆盖旧、新包围盒的并集，增删覆盖单侧，形变用保守边界。光向或投影约定变化整体换代。失效页未重绘时退回较粗有效页或[已有单张阴影](../renderer.md)。 | 预热后的静止视图不重复画干净页。移动或移除柱子，旧阴影消失。旋转太阳后旧代次不得命中。预算和缓存失效率均可查，结果与相同光照下禁用缓存的参照图比较。 |

物理槽尺寸与层数应服从 [WebGPU 设备限制](https://www.w3.org/TR/webgpu/#limits)，在设备初始化时确定可用格式与池上限。举例采用 128 × 128 有效纹素、四周各 4 像素边框、RGBA8、256 槽，单层载荷为 `136 × 136 × 4 × 256 = 18,939,904` 字节，约 18.06 MiB。另算页表、反馈缓冲、解码暂存和在途上传。跨页过滤还需处理边缘和导数，单个瓦片缓存不能自动解决各向异性过滤。

### Agent 可观测性

[Unreal Insights](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-insights-in-unreal-engine)记录跟踪数据，[Animation Insights](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-insights-in-unreal-engine)把动画与玩法性能放在一起观察，[Chaos Visual Debugger](https://dev.epicgames.com/documentation/en-us/unreal-engine/chaos-visual-debugger-in-unreal-engine)能录制与回看模拟状态。建议在[现有 Agent 目录](../agent.md)注册可选诊断操作，按需开启有容量上限的环形记录，默认只收集计数和稳定标识。

1. 每个模拟步记录输入动作 ID、系统阶段、状态转换、动画标记、物理命令数与接触对。每个显示帧记录最近完成步、空间格目标变化、页请求、命中与失效原因、RAM 和估算显存。异步任务保留起止帧及请求代次。
2. 只读摘要返回当前计数，调试权限按实体、步区间、资源类型分页读取。导出时隐藏原始参数与资源地址。写入操作沿同一输入队列，卸载模块后对应操作不可调用。游标指向已覆盖数据时明确返回缺口。
3. CPU 阶段可用 [Performance.measure](https://developer.mozilla.org/en-US/docs/Web/API/Performance/measure)。GPU 时间仅在启用了 [WebGPU timestamp-query](https://www.w3.org/TR/webgpu/#timestamp-query) 时采集，延后读回。缺失时报告不可用，单独保留 CPU 提交时间。
4. 验收用例采用暂停、触发、连进三步、重复绘制、回看碰撞。应只产生一次计分，重复绘制不重发事件。故意延迟加载，能从同一条时间线判断是等待资源、等待物理、预算阻塞还是 GPU 绘制慢。

## 按游戏需求加入

| 能力与依据 | 适用场景、依赖和边界 | 验收 |
| --- | --- | --- |
| [Enhanced Input](https://dev.epicgames.com/documentation/en-us/unreal-engine/enhanced-input-in-unreal-engine)的动作、映射上下文、修饰器和触发器 | 步行转驾驶、蓄力、手柄死区。按来源保存按压状态，面向 ECS 只发送标准动作。键盘、触摸和 Agent 同用一条路径，失焦和切换上下文发取消。 | 两个来源按同一动作，只松一个仍保持。短按在同一步内保留按下和抬起，切换菜单不会误发射。 |
| [Gameplay Tags](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-tags-in-unreal-engine)、[能力](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-abilities-in-unreal-engine)和[效果](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine) | 冲刺、眩晕与持续恢复。明确精确匹配和祖先匹配。动作检查资源、标签和冷却，提交时扣费一次，结束或取消时回收。定时效果按步号记录到期、周期和叠加策略，表现通过事件订阅。 | 同步重复输入仅扣一次。两个来源赋予眩晕，撤销其一不提前解除。暂停、单步和重放产生相同的到期序号。 |
| [Game Features](https://dev.epicgames.com/documentation/en-us/unreal-engine/game-features-and-modular-gameplay-in-unreal-engine) 与 [MassEntity](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-entity-in-unreal-engine) | 开关节庆玩法、群体更新。以现有组件、查询、延迟结构变更与模块依赖实现。Mass 的原型块式存储可作基准对象，迁移前先测吞吐和频繁增删代价。 | 卸载活动层后不遗留实体、操作或资源。固定场景测两种实体密度下的查询耗时和内存。 |
| [StateTree](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine) | NPC 巡逻、追踪、交互。把当前路径、计时器和黑板数据放进组件，从叶到根判断转移，设确定的冲突优先级与单步转移上限。 | 上层危险事件可打断下层任务，退出只释放一次。循环转移报告具体路径。 |
| [Montage](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-montage-in-unreal-engine)、[Notifies](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-notifies-in-unreal-engine)、[Root Motion](https://dev.epicgames.com/documentation/en-us/unreal-engine/root-motion-in-unreal-engine) | 角色连击与脚步。先实现片段、混合权重和时间标记，标记按上次至本次的半开区间触发，循环拆段。根位移交给物理前的移动请求，渲染读取碰撞修正后的位姿。 | 一帧跨过多个标记仍按序各触发一次。暂停重绘无重发，打断关闭命中窗口，撞墙不穿透。 |
| [Animation Budget Allocator](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-budget-allocator-in-unreal-engine) | 大量远景角色。按距离、可见性与重要度分配表现更新频率，可插值上次姿态。需要骨骼采样、表演成本统计和重要角色保底预算。 | 压低预算时远处角色减少采样，权威动作、碰撞和标记时间不变。 |

## 暂缓与重新评估条件

- [动作匹配](https://dev.epicgames.com/documentation/en-us/unreal-engine/motion-matching-in-unreal-engine)依赖姿态库和特征查询。先取得可用动作素材、骨骼采样和目标设备上的内存与搜索基准，再评估它比少量混合片段多覆盖了哪些动作。
- [网络物理重模拟](https://dev.epicgames.com/documentation/en-us/unreal-engine/networked-physics-overview)需要服务端权威、客户端预测和覆盖往返延迟的状态历史。当前刚体快照只提供标识、位姿与接触记录，缺少完整求解器恢复数据。先做同构建、同线程模式的输入回放和容差对比。
- [Nanite](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine)包含离线三角簇处理和跨层无裂缝替换，[Lumen](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine)依赖表面缓存及多路径追踪。优先验证分层几何、[烘焙光照](../lightmap.md)和阴影分页。只有出现代理几何接缝、动态间接光缺失等可量化瓶颈，且能承担额外资产构建与显存成本时，再拆分下一项试验。
