# 游戏世界如何兼顾可预测更新与多线程物理

[研究议题](https://github.com/the-loki/crystal/issues/3) · 2026-12-26 · 下文区分架构建议、上游约束与浏览器实测。

**建议让一个世界只按整数步号提交状态。** 小型 2D 玩法可以在本地执行。启用 Jolt 后由专用 Worker 持有物理世界，优先使用单线程 WASM。需要并行求解时再选择隔离环境中的多线程构建。渲染只读取已完成的快照。这样可以独立验证游戏规则、线程通信和求解器。

## 玩法如何组合

| 机制 | 一手依据 | Crystal 建议 |
| --- | --- | --- |
| ECS | [Bevy 的组件、实体、系统与查询](https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/examples/ecs/ecs_guide.rs#L10-L26) | 实体用稳定 ID 标识，位置、速度、生命值是组件。系统按显式顺序查询，创建和删除推迟到提交点，避免遍历期间改动集合。先用简单存储，按测量结果优化热路径。 |
| 事件信号 | [Godot 节点与信号](https://docs.godotengine.org/en/stable/getting_started/introduction/key_concepts_overview.html#signals)和[直接及延迟调用源码](https://github.com/godotengine/godot/blob/1d0a6fe97e8e19781f4915dafa6f745f795ce73e/core/object/object.cpp#L1373-L1379) | 接触产生一次带步号的事件，结算系统消费后更新分数。界面和音效在提交后订阅，销毁场景时取消订阅。监听器只能提交下一步命令，避免重入当前步。 |
| 响应式信号 | [TC39 Signals 提案中的状态与派生值](https://github.com/tc39/proposal-signals/blob/9124ed91b24bb02ff7408b2fcf5abb6e18b095d7/README.md) | 血条百分比可以从快照派生。两次伤害事件可能得到同一个最终血量，回放仍要保留两条事件。核心无需依赖尚处提案阶段的全局 API。 |
| 组合式玩法 | [Godot 的可嵌套场景](https://docs.godotengine.org/en/stable/getting_started/introduction/key_concepts_overview.html#scenes)和[Bevy 碰撞示例](https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/examples/showcase/breakout.rs#L331-L382) | 用配置和工厂组合角色的移动、碰撞、得分规则。相同规则可以消费 2D 圆与轴对齐包围盒检测结果，或 3D 物理结果。跨线程只传数据，行为在执行端按名称注册。 |

## 一步的边界

1. **采样输入。** 一帧可能执行零次或多次模拟。连续移动保留当前值，跳跃等边沿事件排队到下一步且只消费一次。将实际生效的步号与同一步内的序号写入日志。[Bevy 固定步示例](https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/examples/movement/physics_in_fixed_timestep.rs#L45-L137)
2. **推进模拟。** 建议初值为 60 Hz，每帧最多追赶 4 步。累积时长不足一步时保留余量，过载丢弃的整步时长单独计数，恢复页面时重置计时基准。回放直接按步号驱动。上限是待测的产品选择。[Bevy 虚拟时钟限幅](https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/crates/bevy_time/src/virt.rs#L40-L70)
3. **依次处理命令、玩法、物理、接触结算和结构变更。** 动态刚体由求解器写位置，运动学对象由规则提供目标。每个固定步调用一次 `Step(1 / 60, 1)`。第二个参数把总时长细分为碰撞及积分次数。原生调用返回前会等待内部作业结束。[Jolt 刚体类别](https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Docs/Architecture.md#L13-L40) · [Update 定义](https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Jolt/Physics/PhysicsSystem.h#L156-L162)
4. **提交快照。** 保留相邻两步的位姿，以余量除以固定步长插值。瞬移和新实体直接使用当前位置。Worker 落后时显示最近已提交状态，禁止把显示用插值写回世界。[Bevy 模拟位置与显示位置](https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/examples/movement/physics_in_fixed_timestep.rs#L65-L83)

## 可选加载和线程边界

- **版本固定。** 核对 [npm 的 jolt-physics 1.1.2 元数据](https://registry.npmjs.org/jolt-physics/1.1.2)和 [JS 包导出](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/package.json)。其 [CMake](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/CMakeLists.txt#L103-L112) 指向 [Jolt 5.7.0 的具体提交](https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Jolt/Core/Core.h#L8-L10)。锁定包及完整性，发放时随附 [MIT 许可](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/LICENSE)。核心入口不导入物理包，启用时才动态导入选中的工厂。
- **选择构建。** [上游加载说明](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/README.md#using-the-wasm-flavour)与[发布归档](https://registry.npmjs.org/jolt-physics/-/jolt-physics-1.1.2.tgz)表明，根入口和 `/wasm-compat` 内嵌 WASM，单线程文件 3,235,858 字节，`/wasm-compat-multithread` 为 3,822,289 字节，均为未压缩长度。`/wasm` 与 `/wasm-multithread` 另配同版本 `.wasm.wasm` 文件，保持相邻路径或指定 `locateFile`。多线程加载器会相对自身 URL 启动同名模块，打包改名后要验证子 Worker 路径。
- **两层并发。** 模块 Worker 可以独立跑单线程 WASM。内部 pthreads 另需共享内存，使用独立构建。多线程包启用 SIMD，并预建 16 个池线程。`mMaxWorkerThreads` 限制作业线程，上限还受硬件并发数减一和 16 限制。[Emscripten pthreads](https://emscripten.org/docs/porting/pthreads.html) · [构建脚本](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/build.sh#L20-L32) · [池设置](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/CMakeLists.txt#L69-L79) · [作业系统](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/JoltJS.h#L426-L432)
- **隔离和回退。** 生产环境使用 HTTPS。文档配置 `Cross-Origin-Opener-Policy: same-origin` 和 `Cross-Origin-Embedder-Policy: require-corp`，Worker 响应同步配置嵌入策略。优先同源托管，跨源资源检查 CORS 或 CORP。检查 `crossOriginIsolated`、`SharedArrayBuffer`、共享 WASM 内存与 SIMD 可用性，再执行启动握手。监听错误、反序列化失败和超时。自动模式允许销毁失败实例并重新加载单线程包。强制多线程时明确报错，运行中故障应暂停并从记录重建。[HTML 隔离策略](https://html.spec.whatwg.org/multipage/browsers.html#cross-origin-opener-policies) · [隔离能力](https://html.spec.whatwg.org/multipage/webappapis.html#dom-crossoriginisolated) · [Worker 生命周期](https://html.spec.whatwg.org/multipage/workers.html)
- **数据通道。** 建议请求携带世界代次、递增步号及命令，响应携带相同标识、事件、位姿和诊断。初版只允许一批在途。拒绝过期世界、重复或跳步响应。按实体 ID 关联整数 ID 列和浮点位姿列。转移独立 `ArrayBuffer` 后发送端失去访问权，显示端用完才可归还。不要转移 WASM 堆或包装指针，也不要在主线程阻塞等锁。[HTML 转移算法](https://html.spec.whatwg.org/multipage/structured-data.html#structuredserializewithtransfer) · [主线程阻塞风险](https://emscripten.org/docs/porting/pthreads.html#blocking-on-the-main-browser-thread)

## 内存和回调

- [构建默认值](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/CMakeLists.txt#L33-L40)为 128 MiB 线性内存，关闭增长。[原生设置](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/JoltJS.h#L383-L390)中有 10 MiB 临时分配器，当前 [JS IDL](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/JoltJS.idl#L4061-L4084) 只暴露刚体、配对、接触和线程等上限。`Step` 丢弃原生更新错误码。检查创建是否成功，记录容量和内存水位，达到上限时拒绝新建。[包装实现](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/JoltJS.h#L467-L470)
- 每个模块实例只保留一个活动 `JoltInterface`，其构造和析构管理全局 `Factory::sInstance`。初始化后由接口持有三个过滤设施，及时销毁设置与临时向量。借来的系统、刚体接口和返回值不要重复释放。形状等引用计数对象需要自行持有时配对 `AddRef` 和 `Release`。刚体先 `RemoveBody` 再 `DestroyBody`，最后销毁世界，再确认 Worker 退出。[构造与析构](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/JoltJS.h#L420-L459) · [清理示例](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/Examples/proper_cleanup.html#L20-L96) · [引用计数规则](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/README.md#memory-management)
- [接触监听器](https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Jolt/Physics/Collision/ContactListener.h#L69-L144)可能并发调用且持有锁。只复制必要数据，禁止再取锁或改世界。移除通知到达时刚体可能已销毁，按带序号的 [BodyID](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/JoltJS.idl#L1760-L1765) 校验映射。多线程 JS 回调需在构造世界前按[官方示例](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/Examples/conveyor_belt_threaded.html#L21-L106)和[线程加载逻辑](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/multi-threaded.js)配置各线程脚本。未实现时明确限制该能力，避免依赖仅注册在宿主上的函数。

## 回放与 2D 边界

记录初始场景、种子、系统顺序、固定步长、物理构建、线程模式和每步实际接受的命令。相同二进制与相同修改顺序是 [Jolt 可复现的前提](https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Docs/Architecture.md#L789-L811)。宽相检测候选集可能变化，须再次几何验证。窄相结果、活动刚体及接触回调的顺序也可能变化，按实体对、子形状和事件类型规范化后结算。按步比较状态，报告首次差异。默认[跨平台确定性开关关闭](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/CMakeLists.txt#L21-L23)，不能从一次对比推出跨平台逐位一致。`SaveState` 只记录求解器修改的状态，外部修改、增删刚体与约束要单独恢复。[回滚限制](https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Docs/Architecture.md#L842-L855)

简单 2D 玩法可沿用 [Bevy 的圆与包围盒检测](https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/examples/showcase/breakout.rs#L331-L348)。需要刚体时，设置 [`mAllowedDOFs`](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/JoltJS.idl#L2728-L2737) 为 [`EAllowedDOFs_Plane2D`](https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Jolt/Physics/Body/AllowedDOFs.h#L12-L21)，允许在 XY 平移和绕 Z 转动。碰撞形状仍有三维厚度，要统一深度、重力方向及像素到米的换算。高速薄物体另测[离散碰撞穿透](https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Docs/Architecture.md#L675-L679)。

## 浏览器复核

在 Chromium 159.0.8154.6 无头模式、回环地址、同源静态文件下校验上述 npm 归档完整性。独立模块 Worker 内按[清理示例](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/Examples/proper_cleanup.html)初始化一个碰撞层。静态地板半尺寸 `(8, 0.5, 8)`，中心 `(0, -0.5, 1)`。半径 0.5 的动态球从 `(0, 3, 1)` 以速度 `(1, 0, 9)` 开始，开启平面约束。每步读取球心，120 步后转移 360 个 Float32 数值，销毁刚体和世界。记录嵌套 Worker 构造次数与线性内存大小。

| 构建和环境 | 作业上限 | 子 Worker | 实测结果 |
| --- | ---: | ---: | --- |
| 单线程，无隔离 | 0 | 0 | 三次通过 |
| 多线程，开启隔离 | 2 | 16 | 三次通过 |
| 多线程，无隔离 | 2 | — | 页面报告共享内存要求隔离，7 秒内未就绪 |

六次成功运行的逐步坐标完全相同，末步约 `(1.5599222, 0.4798836, 1)`，Z 始终为 1。发送端缓冲区已分离，线性内存均为 134,217,728 字节，清理后 `sGetFreeMemory()` 返回初值。这只覆盖一个简场景，不代表长时间无泄漏、并行加速或其他浏览器兼容。工程验收还需覆盖不同帧率下同一输入日志、超载、过期响应、创建失败、重复释放、无物理时零下载，以及生产打包后的 Worker 地址。
