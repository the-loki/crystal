# Crystal 验收清单

截至 2026-12-27，以下 WebGPU 功能已接入工作区。实机检查使用 Chromium 和 NVIDIA GeForce RTX 5090 D v2。[复验步骤与环境](testing.md)区分浏览器、GPU、模拟宿主和人工判断的验证范围。其他设备的时延、显存和画质仍需单独测量。

## 运行与扩展

| 交付项 | 复验入口与边界 |
| --- | --- |
| WebGPU 渲染 | `pnpm test:gpu` 创建设备、编译 WGSL、读回像素和间接参数。缺失适配器时报告错误，无 WebGL 回退。 |
| 轻量与模块化 | [分别打包各入口](testing.md#模块与包体)，用 `pnpm size --json` 对照依赖与压缩字节。核心可独立运行，2D 无需引入 3D 与物理。 |
| 智能体 | [离线查询 TypeScript API](agent-coverage.md#离线找代码入口)。运行时只开放宿主登记和授权的操作。[六个示例的 404 个操作实例](agent-coverage.md#复算覆盖率与传输成本)通过调用验证，另查 608 组隐藏操作。常驻的发现、详情、调用三个工具合计 1,008 字节。 |
| 玩法与事件 | [固定步 ECS](gameplay.md)统一管理实体、组件、系统和步内事件。检查暂停、单步、输入顺序、销毁和带种子的重放。 |
| Jolt 与并行任务 | [物理测试](physics.md#验证)运行 WASM 碰撞和独立 Worker。[任务队列](jobs.md)检查可转移快照、取消与回收。共享内存路径依赖浏览器隔离。 |
| 渲染图与自定义通道 | [编译依赖与裁剪](graph.md)，检查资源冲突和瞬态纹理复用。[标准视图](view.md#启动前增删或替换模块)支持启动前配置。运行时可预览、选择已注册的通道。编写新通道用 TypeScript。 |
| 内存与显存 | 对传入[资源账本](resources.md)的模块分别核对登记 RAM 和估算 VRAM。检查预算拒绝、按龄淘汰、在途保护、共享租约与峰值。页槽归还后，固定页池仍占内存。 |
| 开发约束 | `pnpm check` 验证 Biome、150 行函数提醒、共享可空泛型、类型、测试、独立打包与消费者。依赖版本和锁文件固定，另运行 `pnpm audit --audit-level low` 核查已知公告。 |

## 实机渲染

| 交付项 | 复验入口与边界 |
| --- | --- |
| [反向 Z](renderer.md#反向-z) | 3D 相机和阴影统一使用反向 Z。对照[投影矩阵](../packages/geometry/test/matrix.test.ts)、[遮挡层次](../packages/renderer/test/occlusion.ts)与[时域深度](../packages/taa/test/upscale.ts)。 |
| [GPU 驱动绘制](renderer.md#验证) | GPU 按批剔除、压紧可见实例并写入间接参数。CPU 仍编码各批次命令。独立渲染器默认做视锥剔除，标准视图同时有遮挡物和候选时才启用分层深度遮挡。 |
| [虚拟几何](virtual-geometry.md#两款游戏的实测) | 静态高密度网格按屏幕误差选簇，缺页时父级覆盖。核对[相机和阴影的可见列表](cluster-visibility.md)、异步页预算与回收。使用 WebGPU 硬件光栅。 |
| [虚拟纹理](virtual-texture.md)与[虚拟阴影贴图](shadows.md#大范围投影实测) | 分别检查反馈去重、物理页上限、跨页采样、缺页回退，以及定向光按需投影、移动失效、重画和采样。 |
| [浏览器 TSR](tsr.md#实测与复验) | WebGPU 实测静止斜线、运动遮挡、历史拒绝、响应遮罩、切镜和变更分辨率。可对照原生渲染与 1707 × 960 重建到 2560 × 1440。 |
| 间接光与材质 | [光照贴图](lightmap.md)和[分区体积探针](irradiance-volume.md#实测)提供烘焙间接光，动态光源不会自动更新烘焙。用[程序化网格](geometry.md)验证法线、UV、[材质与灯光](renderer.md#光照与材质)。 |
| 天气与特效 | 复核[体积](volumes.md)、[指数高度雾与体积雾](fog.md)、[云层](aerial-clouds.md)、[辉光与曝光](post.md)和[粒子发射、更新和回收](effects.md)。 |
| [2D](2d.md)与[自绘 UI](hud.md) | 核对图集、批次、交互碰撞、布局、裁剪、文字、焦点和命中，使用《潮光》跑完三关。 |

## 试玩与性能

- [三款 3D 游戏实机画面](game-captures.md)及[录像与输入](recording.md#试玩录像)覆盖《风切海岸》夺冠、《雨幕遗庭》首领战和《日冕荒原》六站飞行。游戏的完成条件与画面质量分别核查。
- [日冕荒原](../examples/heliograph/README.md)的六站航程为 82.18 公里。另有[连续八项委托](../examples/heliograph/survey/assignments.json)与[22 个巡览镜头](../examples/heliograph/tour/reel.json)，可在示例集切换。
- [回放采样](profiling.md)用真实比赛、战斗和飞行窗口测量 CPU、GPU 与资源峰值。GPU 时间戳需要设备支持并显式启用。视频的 60 fps 是离线采样率。

## 仍需原生宿主验证

[FSR、DLSS、XeSS 接入契约](temporal.md)覆盖时域帧数据、资源所有权、参数换算和历史失效。已用测试宿主检查调用顺序，并在 WebGPU 上验证输入附件。厂商 SDK 未随仓库分发，需在目标 D3D12 或 Vulkan 宿主和硬件上实测。
