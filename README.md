# Crystal

面向开发者和智能体的 TypeScript 游戏引擎，使用 WebGPU 绘制 2D 与 3D 游戏。实体、关卡进度和玩法状态都在同一个 ECS 世界中。玩家与智能体可以提交相同的动作、逐步重放，并检查对应画面和 GPU 开销。

[![Crystal 示例集，夕阳下的千灯山与可玩场景](docs/images/gallery.webp)](examples/momiji/README.md)

[2K 试玩录像](docs/recording.md#试玩录像) · [实机截图](https://github.com/the-loki/crystal/issues/1#issuecomment-8085348739) · [从一个场景开始](docs/engine.md) · [智能体操作](docs/agent.md) · [验收清单](docs/acceptance.md) · [能力规划](docs/roadmap.md) · [调研地图](https://github.com/the-loki/crystal/issues/1)

## 试玩

使用 Node.js 24.14 以上、pnpm 12.21.0 和支持 WebGPU 的浏览器。在仓库根目录执行

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开 [127.0.0.1:4173](http://127.0.0.1:4173/) 即可切换示例。支持键盘、鼠标和触屏。按 V 启用音效。按左右键在示例之间切换，打开「查看实机截图」可浏览日夜和[竖屏视图](docs/images/gallery-phone.webp)。服务仅绑定本机。远程托管需要 HTTPS，运行时没有 WebGL 回退。

### [日冕荒原 · HELIOGRAPH](examples/heliograph/README.md)

[![HR-07 飞抵日全食观测阵列](examples/previews/heliograph-cover.webp)](examples/heliograph/)

[驾驶科考机](http://127.0.0.1:4173/heliograph/) · [回放主线、委托或巡览](http://127.0.0.1:4173/#heliograph) · [下载 2K 全域短片](https://raw.githubusercontent.com/the-loki/crystal/25f70516aff0defaba1147c971d2d8ee21ef5c1f/video/heliograph-reel.mp4?raw=1) · [六站完整飞行](docs/recording.md#完整飞行分章) · [查看飞行手册](examples/heliograph/README.md#起飞)

在 32 × 32 公里的盐盆上空追踪日食。画面含短暂闪电，可[关闭闪光](http://127.0.0.1:4173/heliograph/?lightning=off)。Enter 领航起飞，抵达观测点并锁定后按住空格。按 M 打开地形航图。自由飞行可接[八项委托](examples/heliograph/survey/README.md#自由飞行委托)，包括贴水测深、穿闸制停、跟踪移动列车和悬停采光。连按两次 C 切入[驾驶舱](examples/heliograph/README.md#机内视角)，沿湖探索[泄洪城、重载铁路、群瀑与流翠泽](examples/heliograph/README.md#航线之外)。在机坪按 J 开始[全域巡览](examples/heliograph/README.md#全域巡览)，按 K 检查实时渲染通道。

### [风切海岸 · SALTLINE](examples/saltline/README.md)

[![冲向跨海大桥的海岸公路赛车](examples/previews/saltline-cover.webp)](examples/saltline/)

[驾驶赛车](http://127.0.0.1:4173/saltline/) · [看夺冠回放](http://127.0.0.1:4173/#saltline) · [下载 2K 夺冠录像](https://raw.githubusercontent.com/the-loki/crystal/6d958bffad7e6f1f49513e80b709863dddedbf64/video/saltline.mp4?raw=1) · [浏览赛道](examples/previews/saltline-coast.webp)

从五车队尾出发，穿过山城、跨海桥和海崖拱廊。W 给油，A、D 转向，穿过增压门后按空格加速。C 切换机位。

### [雨幕遗庭 · VEILWARD](examples/veilward/README.md)

[![雨中的守时者与古庭院](examples/previews/veilward-cover.webp)](examples/veilward/)

[进入遗庭](http://127.0.0.1:4173/veilward/) · [看通关回放](http://127.0.0.1:4173/#veilward) · [下载 2K 通关录像](https://raw.githubusercontent.com/the-loki/crystal/6d958bffad7e6f1f49513e80b709863dddedbf64/video/veilward.mp4?raw=1) · [查看雷暴战斗](examples/previews/veilward-storm.webp)

穿过前庭与吊桥，挑战守时者。WASD 移动，鼠标控制朝向。J 攻击，K 格挡和弹反，Shift 翻滚，E 爆发。

### 更多示例

| [千灯山](examples/momiji/README.md)                                                                                | [宵祭](examples/pinball/README.md)                                                                         | [潮光](examples/tidelight/README.md)                                                                 |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [![五重塔、拱桥与河灯的月夜倒影](examples/previews/moonlight.webp)](examples/momiji/)                              | [![招财猫主题的立体弹珠台](examples/previews/pinball.webp)](examples/pinball/)                             | [![小海獭在珊瑚礁中收集星贝](examples/previews/tidelight.webp)](examples/tidelight/)                 |
| [进入山寺](http://127.0.0.1:4173/momiji/)。按 1、2、3 选择地点，长按空格，在金色区间松手。三盏祈愿灯点亮后看烟花。 | [挑战弹珠台](http://127.0.0.1:4173/pinball/)。空格蓄力，松开发射，A、D 控制拨板。回击一次并拿到 5,000 分。 | [潜入浅湾](http://127.0.0.1:4173/tidelight/)。方向键游动，空格冲刺，躲开海蜇。三个关卡共十八枚星贝。 |

《千灯山》可开[遮挡剔除与时域抗锯齿](http://127.0.0.1:4173/momiji/?occlusion=1&taa=1)。默认使用 4 倍 MSAA。按 M 切换昼夜，P 隐藏界面。参见[同机位对照图、实测开销及限制](examples/momiji/README.md)。

## 调试一局游戏

打开[暂停的潮光](http://127.0.0.1:4173/tidelight/?paused)，在控制台执行以下代码。小海獭游向第一枚星贝，只推进 80 个模拟步，随后返回状态并打印资源预算。

```js
const agent = window.crystal;
console.table(agent.search({ query: "tide" }).value.items);
const action = agent.describe("tide.aim").value;
await agent.invoke(action.id, { x: 355, y: 140 }, action.revision);
await agent.invoke("game.step", { count: 80 });
console.log(await agent.invoke("tide.status"));
console.log(await agent.invoke("resources.status"));
```

示例页主动开放本地读、写和调试权限。引擎的 `connect()` 默认不授予任何操作。MCP 客户端只需常驻 `crystal.search`、`crystal.describe` 和 `crystal.invoke`，操作说明和图片按需获取。以下命令从源码启动单独的暂停场景，作为本地 stdio 服务使用。

```sh
node --conditions=crystal scripts/agent.mjs tidelight --write --debug
```

省略参数时只读。可选 `--debug --gpu-timing` 允许在支持的设备上按需采集 GPU 时间戳。启动千灯山时还可传 `--taa` 或 `--tsr`。详见[授权、回放与 MCP 配置](docs/agent.md)和[帧追踪](docs/engine.md#按帧检查性能)。本地服务需要 Chromium，可设置 `CHROMIUM_PATH` 指向可执行文件。

## 离线找 API

开发者与代码智能体可以直接查询当前工作区，不需要启动浏览器或预建索引。比如执行 `node scripts/api.mjs World.singleton --from @crystal/engine`，会得到可导入的路径、类型签名和源码行。省略查询词可列出包和子入口。详见[离线检索、实时操作覆盖率和消息开销](docs/agent-coverage.md)。

## 构建自己的游戏

先查[包目录与导入迁移表](packages/README.md)，再按功能选择入口。当前通过 pnpm 工作区使用。应用按需用 `workspace:*` 声明所用的 `@crystal/*` 模块。开发条件 `crystal` 直接解析 TypeScript 源码，普通 ESM 导入前执行 `pnpm build`。仓库没有发布 npm 包。推荐从 [ECS 与相机组成的最小 3D 示例](docs/spatial.md)或[绘制第一批 2D 精灵](docs/2d.md)开始。

| 需要做的事     | 入口                                                                                                                                                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 管理游戏状态   | [固定步 ECS、步内事件和回放](docs/gameplay.md) · [输入映射](docs/input.md) · [插件生命周期](docs/engine.md)                                                             |
| 创建 3D 世界   | [空间层级与批次](docs/spatial.md) · [程序化几何](docs/geometry.md) · [GLB 模型与动画](docs/gltf.md) · [世界分区](docs/partition.md)                                     |
| 自定义渲染     | [GPU 剔除、间接绘制与材质](docs/renderer.md) · [渲染图与纹理复用](docs/graph.md) · [HDR 与后处理](docs/post.md) · [时域抗锯齿](docs/taa.md)                             |
| 调整画面       | [可扩展的场景视图](docs/view.md) · [时域超分辨率](docs/tsr.md) · [空间体积](docs/volumes.md) · [高度雾和体积雾](docs/fog.md)                                            |
| 管理光照       | [分块局部光源](docs/lights.md) · [静态间接光烘焙](docs/lightmap.md) · [虚拟阴影贴图](docs/shadows.md) · [天空与体积云](docs/sky.md) · [环境光探针](docs/environment.md) |
| 控制驻留成本   | [异步资产](docs/assets.md) · [RAM、VRAM 与淘汰](docs/resources.md) · [几何流送](docs/streaming.md) · [共享页表](docs/pages.md) · [虚拟纹理](docs/virtual-texture.md)    |
| 增加交互与特效 | [2D 与自绘 UI](docs/2d.md) · [粒子系统](docs/effects.md) · [Jolt 物理](docs/physics.md) · [Worker 并行计算](docs/jobs.md)                                               |
| 播放动画与声音 | [动画混合与 GPU 蒙皮](docs/animation.md) · [程序音效和空间混音](docs/audio.md) · [原生画布录像](docs/recording.md)                                                      |
| 规划原生扩展   | [FSR、DLSS、XeSS 的宿主契约](docs/temporal.md) · [图形路线](docs/graphics-roadmap.md)                                                                                   |

浏览器使用原生 WebGPU。静态表面和动态物体可分别使用[光照贴图](docs/lightmap.md)和[体积探针](docs/irradiance-volume.md)接收一次漫反射。高密度模型可用[GPU 虚拟几何](docs/virtual-geometry.md)，广域地形可用[随相机移动的网格](docs/clipmap.md)。厂商超分需要另行提供原生宿主和运行时。涉及 Three.js 的迁移需要改写对象和材质接口。

## 验证

```sh
pnpm check
pnpm size
pnpm bench
pnpm bench:examples
pnpm audit
pnpm test:browser
pnpm test:examples
pnpm test:agent
```

`pnpm check` 包含 Biome、共享可空泛型规则、TypeScript、单元测试、ESM 构建和隔离的消费者类型检查。`pnpm bench:examples` 和后三个浏览器验证命令需要 Chromium 和可用的 WebGPU 适配器。若本机缺少 Chromium，可用 `pnpm exec playwright-core install chromium` 单独安装。参见[验证环境、范围与数据口径](docs/testing.md)。
