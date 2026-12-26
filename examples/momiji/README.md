# 千灯山

夕照下的山寺和水上灯会。三个地点各有一盏祈愿灯。选择地点，按住按钮或空格，指示器到达金色区间时松开。三盏都点亮会切换到月夜，并在寺后放烟花。

在仓库根目录运行 `pnpm dev`，浏览器打开 [千灯山](http://127.0.0.1:4173/momiji/)。点击地点或按 1、2、3 进入近景。拖动或用方向键环顾，滚轮缩放，M 切换昼夜，P 隐藏界面，Esc 返回，R 重开。隐藏界面时轻触画面恢复。

首次进入时静音。点右上角的扬声器或按 V 开启[风声、点灯与烟花音效](sounds.ts)，可用滑条调节音量。进入拍照模式后，开关随界面隐藏。烟花声按照升空表中每朵烟花的爆破时刻稍晚传到耳边。

## 技术实现

- 游戏逻辑在 ECS 组件和系统里运行。键盘、指针和 Agent 都把输入排入同一条队列。由系统产生的点灯事件交给粒子系统。河灯、枫叶和飞鸟用模拟时间重算，暂停时可以重复绘制。
- [建筑](pagoda.ts)、[庭园](garden.ts)与[树木](trees.ts)由参数生成。程序化塔顶、屋脊瓦当、梁柱、窗格、灯罩和树冠共用网格。地形用层级页在约 4 MiB 网格预算内按误差细化。
- [场景](scene.ts)依次执行镜像反射、主视图、HDR 后处理和粒子叠加。主视图使用虚拟阴影、瓦片灯光与间接绘制。湖面使用虚拟纹理采样涟漪，塔前接收面使用一次漫反射烘焙。自绘 UI 单独按屏幕逻辑尺寸布局。
- [操作](operations.ts)可检查灯光、相机、几何可见数、阴影和水面页表。进入 `?paused`，用 `garden.focus` 选择 0 到 2，再用 `garden.hold` 和 `game.step` 控制蓄力。当前目标和容差由 `garden.state` 提供。
- `pnpm test:examples momiji` 用真实浏览器完成键盘点灯、三处通关、重开和窄屏操作。图中按实例展开的三角形数量包含屏幕外模型，和硬件实际通过深度测试的像素量不同。

## 三灯齐明

在 `?paused` 下按 1、2、3 的顺序选地点，每处按住空格分别推进 37、27、46 步，松开后各推进 72 步。按 P 隐藏界面，再推进 84 步可看到第一轮金、红、青三色烟花。使用 Agent 时，按键对应 `garden.focus`、`garden.hold` 和 `garden.photo`，步数传给 `game.step`。再次按 P 可以恢复界面。

[烟花编排](festival.ts)根据全景相机和宽高比确定一组世界坐标，移动镜头时仍能看到烟花被塔檐遮住。每 7.2 秒循环一组 12 枚礼花，颜色、种子、升空与下坠速度由模拟时间决定。主视图和湖面镜像共用同一组[火花轨迹](../../docs/effects.md#烟花与拖尾)。它们先写入 HDR，再经过主视图的辉光与色调映射。倒影受水面纹理、镜面分辨率和遮挡影响。

`garden.state` 的 `festival` 是通关后的秒数。暂停中的 `gpu.preview` 不推进礼花时钟。`garden.stats` 的 `fireworks.active` 表示当前升空或正在绽放、渐消的礼花总数，`fireworks.bytes` 表示两组常量的显存字节数，CPU 端也有同样大小的数组。首次发射时才创建资源，切回白天或重开时释放。点灯火花仍属于 `particles`。

## 遮挡剔除

默认关闭。访问[千灯山遮挡演示](http://127.0.0.1:4173/momiji/?occlusion=1)可从首帧启用。五重塔的墙体、楼板、实体屋面和岛岸共 60 个实例、36,480 个三角形，使用[当帧分层深度](../../docs/renderer.md#分层深度遮挡剔除)挡住后面的装饰。屋脊和檐口单独成批，保留主画面的几何细节。树叶、河灯、飞鸟和湖面不作遮挡物。反射相机和太阳各自判断可见性。

在 `?paused` 模式下可以用写权限切换，指令在下一步模拟生效。重开保留当前偏好。

```js
await window.crystal.invoke("garden.occlusion", { enabled: true });
await window.crystal.invoke("game.step", { count: 1 });
const { value } = await window.crystal.invoke("garden.stats", {});
```

- `instances = frustumCulled + occluded + visible`。三项分别为主视图的画外实例、视锥内被遮挡剔除的实例和送入间接绘制的实例。总数含动态装饰及地形。
- `occludedTriangles` 按静态庭园批次的索引数估算省去的三角形，与静态总量 `triangles` 对照。它不含动态装饰、地形、阴影和反射，也未扣除额外的遮挡物绘制。
- `occlusionLevels` 表示深度金字塔层数。关闭后为 0，金字塔与尺寸常量在 GPU 完成后释放。为支持随时切换，主视图每个非空批次始终保留 4 字节计数器。

### 单机对照

使用 Chromium 无头 WebGPU、NVIDIA Blackwell 和 4 倍 MSAA 测量。先固定夕照视角并预热阴影页，再按关、开、开、关分四组录制，组内前五帧不计。每组桌面尺寸采样 30 帧，窄屏尺寸采样 24 帧。临时 GPU 时间戳记录首个计算通道到最后一个 UI 通道之间的中位耗时，单位为毫秒，不含 CPU 编码和呈现等待。实例数取桌面尺寸的一次读回，动态装饰会使其略有波动。

| 视角   | 1440×900 送绘实例，关 → 开 | 遮挡剔除 | 静态三角形减少 | 1440×900 毫秒，关 → 开 | 390×844 毫秒，关 → 开 |
| ------ | -------------------------: | -------: | -------------: | ---------------------: | --------------------: |
| 全景   |             10,685 → 9,138 |    1,547 |         44,846 |          8.093 → 8.030 |         2.662 → 2.679 |
| 五重塔 |              8,286 → 6,176 |    2,110 |         73,842 |        12.319 → 11.728 |         4.034 → 3.864 |
| 朱雀桥 |              4,104 → 3,746 |      358 |          9,040 |          9.790 → 9.762 |         2.402 → 2.446 |
| 浮灯门 |              2,312 → 2,022 |      290 |          7,594 |          8.097 → 7.992 |         2.520 → 2.542 |

塔前近景的细部最密，收益最明显。其余机位的收益小，窄屏部分机位略慢。窄屏数据只改变同一 GPU 的视口尺寸，移动设备需要另测。`pnpm test:examples momiji` 会对照启停时的预览图、实例计数和资源回收，再验证相机移动、点灯与窄屏交互。

录制会保存每一步的遮挡开关命令。初始状态由启动参数决定，使用 `?occlusion=1` 时录像的场景标识为 `momiji/v1-occlusion`。默认场景标识是 `momiji/v1`。回放需要匹配相同的初始标识，避免录制时就已打开的剔除设置被忽略。

## 可选时域抗锯齿

进入[时域模式](http://127.0.0.1:4173/momiji/?taa=1)或[暂停并开启时域与遮挡](http://127.0.0.1:4173/momiji/?paused&taa=1&occlusion=1)。默认主视图使用 4 倍 MSAA。设置 `taa=1` 后，主视图改用单采样 HDR 加[时域抗锯齿](../../docs/taa.md)，在主场景和辉光之间增加 `TemporalAA` 通道。启动参数决定主视图有没有运动向量和历史资源，切换模式需重新加载。其他示例不包含此包。

![千灯山默认 MSAA 与时域抗锯齿对照，底部为屋檐和桥栏的两倍局部图](../../docs/images/momiji-taa.webp)

图中两组使用相同的 1024×640 夕照全景和游戏时间。两组均关闭遮挡剔除，后处理强度相同。时域模式使屋檐高亮和远处水面更平滑，部分细节变柔。镜面反射保持原有未抖动投影。点灯粒子与 UI 在时域处理后绘制。烟花、水波与反射内容没有独立的运动向量，快速变化时仍可能拖影。落叶、河灯和鸟翼使用稳定的运动标识，循环回到起点时更换标识。

### 检查与重置

`garden.stats` 的 `taa.enabled` 标识当前模式。只有时域模式注册以下三个操作。通过示例提供的 Agent 可直接执行。

```js
await window.crystal.invoke("game.pause");
await window.crystal.invoke("garden.taa.stats");
await window.crystal.invoke("garden.taa.sample", { x: 100, y: 80 });
await window.crystal.invoke("garden.taa.reset");
await window.crystal.invoke("gpu.preview", { maxWidth: 640 });
```

- `garden.taa.stats` 需要读权限，返回帧号、分辨率、历史占用、抖动和最近一次重置的原因。`garden.taa.sample` 需要调试权限，用渲染像素坐标读取线性 HDR 颜色、最近深度与有效累积量。两者都不重绘。
- `garden.taa.reset` 需要写权限，丢弃历史并从首个抖动位置重新开始。下一次绘制前没有可采样的历史。`garden.refresh` 更新资源页时也会清空历史。尺寸变化、昼夜或灯光强度切换、游戏时间回退、相邻绘制相隔超过 0.125 秒模拟时间或相机位移超过 2 个场景单位，都让当前帧跳过历史混合。
- `game.step` 即使推进多个模拟步，也只在最后绘制一帧。`gpu.preview` 和 `gpu.sample` 每次各重绘一帧，即使暂停也会推进抖动、颜色历史和虚拟页反馈。录制保存游戏输入，不记录这些重绘或历史重置。时域开关不改变游戏状态和回放场景标识。
- 主视图的八相位抖动同时用于视锥剔除和已启用的分层深度剔除。静止镜头也可能因边界像素变化而请求不同的页。在 1024×640 时，双缓冲历史占 15 MiB，另有运动向量与前帧变换。这条路径省去了主视图的 4 倍多采样附件。

### 复现图中条件

分别打开 `?paused` 和 `?paused&taa=1`，将画布的实际像素尺寸固定为 1024×640。首帧后调用 `garden.photo` 和 `game.step({count: 1})` 隐藏 UI。连续等待 36 次 `gpu.sample({x: 10, y: 10})` 完成以预热页池。时域组再执行一次 `garden.taa.reset`。然后两组均按顺序调用 23 次 `gpu.sample` 和一次 `gpu.preview({maxWidth: 1024, maxHeight: 640})`。总绘制次数均为 62，模拟停在第 1 步。图中上排为缩略图，下排截取原图局部并按最近邻放大两倍。

一次 Chromium 无头 WebGPU、NVIDIA Blackwell 运行中，用 `garden.pages` 对比最后 24 次绘制前后的 `updates`。默认组的阴影和水面页均未增加写入，时域组分别增加 10 次和 36 次。页反馈是异步的，结果受分辨率、相机、页容量和调度影响。静态截图和单次计数不能说明其他设备上的帧率或运动画质。

## 画布尺寸

桌面端按视口与设备像素比绘制，长边上限 2560 像素，总像素上限 2560 × 1440，超出时按同一倍率缩小两边。设备像素比 1、视口 2560 × 1440 时默认路径使用原生 QHD。可用 `gpu.inspect` 核对实际画布尺寸。

## 实时调整画面

从[体积雾、自动曝光和 TSR](http://127.0.0.1:4173/momiji/?fog=volume&exposure=auto&tsr=quality)开始，按 M 对照昼夜。默认使用前向距离雾、固定曝光与全尺寸 MSAA。以下设置只影响画面，录制的玩法输入可以在不同配置之间复用。

| 地址参数                                           | 行为                                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `fog=off`、`height`、`volume`                      | 关闭雾、双层指数高度雾或带灯光散射与虚拟阴影的体积雾。三种模式同时移除镜面相机的距离雾，避免水面重复衰减 |
| `exposure=auto`                                    | 自动测光。曝光上下限为 0.67 和 1.65                                                                      |
| `bloom=0`                                          | 关闭辉光并释放对应暂存纹理                                                                               |
| `tsr=quality`、`balanced`、`performance`、`native` | 按宽高各 2/3、0.58、1/2、1 渲染再做时域解析。`tsr=1` 等于质量档。与 `taa=1` 同时指定时优先使用 TSR       |

[天气配置](climate.ts)把溪流、岸边和塔前的雾放在 ECS 的胶囊、旋转盒与球形体积中。靠近朱雀桥时，第四个体积调整相机的饱和度、辉光和色温。[画面合成](scene.ts)在内置的 [SceneView](../../docs/view.md) 上加入依赖镜面反射的湖面与显示分辨率下的萤火，最后绘制文字和交互界面。镜面通道不再单独计算水面另一侧的体积光路。

用 `?paused&tsr=quality` 打开示例，在浏览器控制台运行下列调用。MCP 客户端可用 `node --conditions=crystal scripts/agent.mjs momiji --tsr --debug --write` 发现相同操作。预览不修改当前选择，旧修订号会被拒绝。

```js
const invoke = (id, args = {}) => window.crystal.invoke(id, args);
const selection = { fog: "volume", exposure: "auto", resolution: "balanced" };
const { value: graph } = await invoke("garden.graph.preview", { selection });
await invoke("garden.graph.select", { selection, revision: graph.revision });
await invoke("game.step", { count: 1 });
await invoke("garden.fog.stats");
await invoke("garden.fog.sample", { x: 0, y: 0, z: 12 });
await invoke("garden.exposure.histogram");
await invoke("volumes.sample", { position: [-5, 0.65, -0.1] });
await invoke("garden.stats");
```

`garden.fog.set` 可以覆盖雾层、相函数、局部体积和网格质量。传入空对象清除覆盖并切回距离雾。用 `garden.exposure.lock` 锁定曝光后检查灯光变化，用 `garden.exposure.reset` 在下一帧直接跟随新目标。锁定、切图和改画质均不改变模拟时钟。

### 同机位实测

| [夕照，原生](../../docs/images/momiji-fog-day.webp)      | [月夜，原生](../../docs/images/momiji-fog-night.webp)        | [夕照，TSR 质量档](../../docs/images/momiji-fog-tsr.webp)          |
| -------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| ![夕照下湖边的雾](../../docs/images/momiji-fog-day.webp) | ![夜色中桥灯的散射](../../docs/images/momiji-fog-night.webp) | ![用时域超分辨率重建的夕照](../../docs/images/momiji-fog-tsr.webp) |

三张图均为 Chromium WebGPU 的 2560×1440 交换链读回，保留正常游玩界面。使用 `?paused&fog=volume&exposure=auto`，月夜组在第一步前按 M，TSR 组另加 `&tsr=quality`。初始绘制后按每步一帧推进 15 次。前两组主视图在原生尺寸使用四倍 MSAA，TSR 组把 1707×960 的单采样三维画面重建到全尺寸，UI 仍使用原生分辨率。此时两条路径在资源账本的显存用量分别约为 279 和 199 MiB，包含场景网格、阴影页、反射和历史等已登记资源。未计浏览器和驱动内部开销。
