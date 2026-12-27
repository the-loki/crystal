# HELIOGRAPH · 日冕荒原

在同一张地图上飞越 32 × 32 公里的内陆盐盆。研究机 HR-07 从南岸起飞，沿低空航标穿过[盐湖](lagoon/README.md)，从[西侧露天矿](quarry/README.md)到北方太阳观测阵列。以米为单位，海拔零点为盐湖水面，北方为 −Z。外圈山体只延伸天际线，计入可探索面积的区域是 X 和 Z 各 −16000 至 +16000 米。

## 起飞

运行 `pnpm dev` 后打开[日冕荒原](http://127.0.0.1:4173/heliograph/)。第一次玩建议在[机坪](../../docs/images/heliograph-apron.webp)按 Enter 起飞。领航会用推力和姿态控制飞行，带你接近六个接收区。看到锁定提示再按住空格，完成一次连接后松开。最后到达日冕观测站时可以看完整的日食。

| 想做什么   | 操作                                                                            |
| ---------- | ------------------------------------------------------------------------------- |
| 手动驾驶   | W 推进，S 减速悬停，A、D 转向，Q 降低，E 上升，方向键上、下控制俯仰，Shift 加速 |
| 交还领航   | F，手动输入会再次接管。G 单独切换飞行辅助                                       |
| 看路和取景 | C 切换机位，拖动环视，H 隐藏仪表，V 开关声音                                    |
| 全域巡览   | 机坪或结算时按 J，逗号和句号切换镜头，空格定格或继续，再按 J 返回               |
| 机载分析   | K 打开或关闭[实时对照](#机载分析)，方括号切换通道，反斜杠调节分屏比例           |
| 时段与气象 | N 轮换日落、午夜、晨曦、正午、昼夜循环与午后。B 轮换晴、雨、雾、沙尘与分区天气  |
| 标记地点   | M 展开实测地形航图，点选位置，滚轮或加减键缩放，Home 清除标记                   |
| 重新尝试   | R 恢复到安全位置，X 返回起点，Esc 暂停，Enter 跳过过场                          |
| 自由飞行   | 起飞前或结算时按 T。打开航图用 Z 翻页，或按 1 到 8 直接出发                     |

触屏可用左右两组飞控和中间的领航、恢复、扫描。隐藏仪表后点右上角暂停键，选择“仪表”即可恢复飞控。手柄按方向键右进入自由飞行，按 View 打开[委托航图](../../docs/images/heliograph-pad-map.webp)，用 LB 或 RB 翻页，A、B、X、Y 分别选当前四项。按钮和手柄通过[同一张动作表](controls.ts)驱动游戏。[八项委托](survey/trials.ts)可连续飞行，无需返回起点。

- **F01 利维坦巡检**。抵达艇侧后按住扫描，随领航绕行半圈。转回原方向会抵消已经积累的角度。
- **F02 风门竞速**。到达南侧入口后按住加速，保持海拔 360 至 402 米、速度至少每秒 160 米，连续穿越 230 米赛段。
- **F03 东港精降**。到圆形甲板上空后按住下降，接地并停稳两秒。
- **F04 气象中继**。抵达气象球附近，在接收区内连续采集三秒。
- **F05 贴水测深**。对准泉口岩塔，按住 Shift，海拔保持在 71 至 86 米之间，穿过四道蓝框。入段和测深全程至少每秒 172 米。
- **F06 闸道制停**。用 W 通过泄洪闸。橙色短条是停机区，白点预测制动落点。看到“立即制动”后松开 W，按住 S，停稳一秒。
- **F07 重载追踪**。保持悬停，用 A 或 D 找到列车中段。锁定后按住空格 1.6 秒。列车停车、折返时，瞄准点仍跟随第 13 节车厢。
- **F08 虹雾采光**。在海拔 149、95、41 米处依次悬停。每次按住空格 0.75 秒，松开后按 Q 下降。按提示提前松开 Q，留出减速距离。过低时用 E 上升。

错过入口时，用 F 让领航重新进近。用触屏时按“引导”。[八项委托的实机输入](survey/assignments.json)保存了从机坪到两页全部集齐的过程。[回放和状态字段](survey/README.md#自由飞行委托)可用于自动检查。

| 贴水与制停                                                     | 追踪与采光                                             |
| -------------------------------------------------------------- | ------------------------------------------------------ |
| ![湖面测深](../../docs/images/heliograph-transect.webp)        | ![追踪列车](../../docs/images/heliograph-convoy.webp)  |
| ![穿过闸室](../../docs/images/heliograph-spillway.webp)        | ![瀑布第一层](../../docs/images/heliograph-upper.webp) |
| ![制动落点](../../docs/images/heliograph-brakes.webp)          | ![第二层取景](../../docs/images/heliograph-prism.webp) |
| ![进阶委托完成](../../docs/images/heliograph-assignments.webp) | ![第三层采光](../../docs/images/heliograph-mist.webp)  |

[选择六站勘测、八项委托或全域短片](http://127.0.0.1:4173/#heliograph) · [2K 画面对照](../../docs/game-captures.md#南岸起飞与潮汐门) · [飞行输入](../replays/heliograph.json) · [实机起飞](../previews/heliograph.webp) · [盐湖](../previews/heliograph-lake.webp) · [风门峡](../previews/heliograph-ravine.webp) · [全食](../previews/heliograph-corona.webp)

| [航图](../../docs/images/heliograph-chart.webp)              | [气象中继](../../docs/images/heliograph-beacon.webp)    |
| ------------------------------------------------------------ | ------------------------------------------------------- |
| ![六站航线](../../docs/images/heliograph-chart.webp)         | ![气象球视角](../../docs/images/heliograph-beacon.webp) |
| ![东港降落](../../docs/images/heliograph-deck.webp)          | ![环绕利维坦](../../docs/images/heliograph-orbit.webp)  |
| ![基础委托完成](../../docs/images/heliograph-base-jobs.webp) | ![观测完成](../../docs/images/heliograph-report.webp)   |

## 机内视角

勘测或自由飞行时按两次 **C** 进入[光学观测舱](cockpit/README.md)。拖动鼠标可转头观察侧窗、后方舱壁和机下进近仪。主屏显示航向、速度、姿态和离地高度，导航目标与领航、委托或手动标记一致。H 隐藏屏幕提示，实体仪表仍在工作。手机可点暂停菜单切换视角，参见[触控布局](hud/COCKPIT.md)。

| 起飞与扫描                                                    | 进近与穿云                                                   |
| ------------------------------------------------------------- | ------------------------------------------------------------ |
| ![离开机坪](../../docs/images/heliograph-cockpit-lift.webp)   | ![进入艇库](../../docs/images/heliograph-cockpit-moor.webp)  |
| ![锁定后扫描](../../docs/images/heliograph-cockpit-scan.webp) | ![越过山脊](../../docs/images/heliograph-cockpit-front.webp) |

## 全域巡览

在机坪或结算画面按 **J**。23 条[相机路径](../../docs/geometry.md#按时间取景)会在 226 秒内循环一次。沿断船推进，穿过帆布灯市、上闸和泄洪道，从跌水和彩池飞抵流翠泽，跟随迁徙的鸟群和远处的列车、虚拟岩壁与峡谷桥，再登上雷达站，穿过潮汐门的岩拱，最后观察日食和盐湖极光。

- 用逗号和句号或左右按钮换镜头。空格定格相机路径。列车和鸟群仍在移动，伴行视角跟随各自的目标。需要世界也静止时按 Esc。
- 按 H 隐去界面，切换镜头时保持隐藏。按 K 可分析正在看的区域。N 可覆盖分镜时段，B 可改变天气。手动时段影响后续镜头，重新进入巡览恢复预设。日食镜头需要预设时段。
- 巡览期间，地形与分区流送、气象观察会跟随镜头，飞行器保留原位置。返回机坪后可正常起飞，巡览不会代替飞行完成勘测。

| [机坪入口](../../docs/images/heliograph-tour-menu.webp)与西岸   | [移动列车](../../docs/images/heliograph-tour-freight.webp)与山脊    |
| --------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![码头与泄洪城](../../docs/images/heliograph-tour-harbour.webp) | ![探空气球和雷达站](../../docs/images/heliograph-tour-weather.webp) |
| ![灯市](../../docs/images/heliograph-tour-market.webp)          | ![泄洪道](../../docs/images/heliograph-tour-lock.webp)              |
| ![日食](../../docs/images/heliograph-tour-umbra.webp)           | ![极光](../../docs/images/heliograph-tour-curtain.webp)             |

[无界面巡览输入](tour/reel.json)从每条路径选一段，合计 3,804 步。打开[示例集](http://127.0.0.1:4173/#heliograph)，在「通关回放」菜单选择「全域短片」即可实时播放，约 63.4 秒。

### 潮汐门

在机坪按 **J** 后，趁首个镜头还在播放，连按三次 **逗号键**。这条 12 秒的镜头从盐湖上空下降，贴着灯索下方穿过砂岩拱门。按空格定格，再按 H 隐藏界面。手飞可从南岸往东北方寻找两座信号楼，沿箭头之间的水面通过。

[![潮汐门双塔与水面](../previews/heliograph-narrows.webp)](lagoon/README.md#潮汐门)

智能体可在机坪或结算画面向 `survey.input` 提交 `{"action":{"type":"view","id":"narrows","progress":0,"playing":true}}`。用 `game.step` 推进模拟。将 `progress` 设为 `0.42` 并把 `playing` 设为 `false`，可固定在进门前观察水面和塔楼。

| 近距离取景                                                     | 拓展视野                                                       |
| -------------------------------------------------------------- | -------------------------------------------------------------- |
| ![浅滩鸟群](../../docs/images/heliograph-pale.webp)            | ![跟随迁徙编队](../../docs/images/heliograph-flyway.webp)      |
| ![沿湖伴飞](../../docs/images/heliograph-flock-tracking.webp)  | ![粉色盐壳与泡沫](../../docs/images/heliograph-rose-edge.webp) |
| ![风雨中的芦苇岸](../../docs/images/heliograph-rain-bank.webp) | ![岸边草地](../../docs/images/heliograph-low-bank.webp)        |
| ![夜市街角](../../docs/images/heliograph-neon.webp)            | ![日落铁路](../../docs/images/heliograph-evening-line.webp)    |

## 航线之外

六站航迹外也能自由飞行。下面的 X、Z 以米计。航图上方是北方。接近设施时用 S 减速，主线中按 F 可交还领航。在机坪按 T 则直接进入自由飞行。

| 低飞经过                            | 方位与观察点                                                                                                                                                               |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 泄洪城 FALLREACH                    | 盐湖西岸的 (-2944, 4928)。从东边跨过断船和装卸吊臂。在海拔 389 米穿越上方闸门，海拔 55 米穿越下方泄洪道，或沿 455 米高的空中街区转向湖面。闸道两端的山体与建筑都有碰撞体。 |
| [HX-25 重载线](rail/README.md)      | 位于 (-5352, -6656) 与 (-864, -6420) 两站之间。沿 5.42 公里轨道伴飞。发车前可看到供料和升降厢动作。25 节车厢共 29 个随车运动的碰撞盒，经过时与车顶保持距离。               |
| [流翠泽](oasis/README.md)           | 南岸有六处不同水位的湖泊。从 (4912, 11104) 向东北飞到 (5736, 10472)，海拔 77 米时可在岩塔间通过。向东越过 (7976, 11008) 的玫红盐滩，或向南去 (6032, 11869) 的苇丛。        |
| [西峡群瀑和盐池](cascade/README.md) | 西峡 (-10816, 7904) 有落差约 320 米的瀑布、湿壁植物与雾滴。向东沿水系去 (-6424, 5240) 的三重瀑布，再到 (2496, 2880) 的盐泉阶地。背向太阳贴近雾幕可寻找虹彩。               |

| 泄洪城与临水吊机                                               | 午夜航灯与闸道                                                 |
| -------------------------------------------------------------- | -------------------------------------------------------------- |
| ![泄洪城](../../docs/images/heliograph-waterworks.webp)        | ![夜间闸门](../../docs/images/heliograph-gate-night.webp)      |
| ![拆船码头](../../docs/images/heliograph-split-hull.webp)      | ![夜间泄洪道](../../docs/images/heliograph-sluice.webp)        |
| 重载线与西站                                                   | 跨径桥与东站                                                   |
| ![HX-25 机车](../../docs/images/heliograph-locomotive.webp)    | ![高架桥上的列车](../../docs/images/heliograph-viaduct.webp)   |
| ![日食期间的西站](../../docs/images/heliograph-ore-light.webp) | ![东站换热塔](../../docs/images/heliograph-exchange.webp)      |
| 西峡与水雾                                                     | 盐泉与阶地                                                     |
| ![峡口三瀑](../../docs/images/heliograph-falls.webp)           | ![阶地浅池](../../docs/images/heliograph-terrace.webp)         |
| ![黎明瀑布](../../docs/images/heliograph-plume.webp)           | ![近处水雾中的虹彩](../../docs/images/heliograph-rainbow.webp) |

用 `survey.stats` 查看 `districts` 各区域上次提交的批次与实例数。这是视锥和遮挡剔除之前的数量。远处可能只有简化轮廓。用 `moving` 读取列车与采样船各段碰撞盒当前的世界姿态。检查渲染层是否缺失时，可再核对 `local.omitted`、`shadows.feedbackErrors` 和 `partition.failed`。

### 湖泊和湿地

| [湿地全貌](../../docs/images/heliograph-oasis-air.webp)  | [机载航图](../../docs/images/heliograph-wetmap.webp)            |
| -------------------------------------------------------- | --------------------------------------------------------------- |
| ![水际岩塔](../../docs/images/heliograph-tufa.webp)      | ![低空穿过水道](../../docs/images/heliograph-oasis-flight.webp) |
| ![盐度渐变](../../docs/images/heliograph-tangerine.webp) | ![盐壳与石灰华](../../docs/images/heliograph-travertine.webp)   |
| ![水边的棕榈](../../docs/images/heliograph-grove.webp)   | ![日落前的湾岸](../../docs/images/heliograph-oasis-bay.webp)    |
| ![湿地草滩](../../docs/images/heliograph-reedbed.webp)   | ![近水香蒲](../../docs/images/heliograph-cattails.webp)         |

`survey.ground` 会分别给出原始地形 `elevation` 和飞行采用的地表高度 `surface`。在水下另有水位 `water`，例如 `{"x":5272,"z":10872}` 的水位为 68 米。石灰华和棕榈树干采用近似碰撞体，避让时还要考虑机翼宽度。巡览可直接输入 `saltern`、`springs`、`grove`、`reedbed`、`colony`、`migration`、`brine`。

## 机载分析

在[机坪](../../docs/images/heliograph-controls.webp)或飞行中按 K，进入[机载分析](../../docs/images/heliograph-monitor.webp)。触摸屏可点通道两边的箭头切换。面板开启期间模拟继续运行。要看清切换前后的差别，先悬停或停在机坪。

| 通道                                                                                                          | 观察方法                                                                                                                |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 最终画面                                                                                                      | 读底部的提交实例、引擎登记的 RAM 与显存、三类缓存的驻留页和总页数。预算数值不含浏览器与驱动额外开销。                   |
| [反向深度](../../docs/images/heliograph-range.webp)                                                           | 从反向 Z 恢复到相机的距离，用对数色带保留近处变化。黑色代表没有表面。按反斜杠轮换半屏、全屏、四分之一和四分之三分界线。 |
| [世界法线](../../docs/images/heliograph-axes.webp)                                                            | 看机翼与进气口的曲面，RGB 分别编码法线分量。                                                                            |
| [粗糙度](../../docs/images/heliograph-finish.webp)与[正入射反射率](../../docs/images/heliograph-fresnel.webp) | 在同一机位对照漆面、裸金属与地坪。                                                                                      |
| [间接光](../../docs/images/heliograph-bounce-view.webp)                                                       | 读主通道保存的间接光。画面已抵消预曝光。                                                                                |
| [运动矢量](../../docs/images/heliograph-velocity.webp)                                                        | 起飞后对照机身和湖面。位置相对画面稳定的部分较暗。                                                                      |
| 几何簇、几何分页、驻留状态                                                                                    | 仅对虚拟岩石着色。叶页为绿、父页为蓝，等待细节时显示橙色回退。用固定网格启动时自动略过三个通道。                        |

底部的 Y、U、I、O、L 分别调整时域重建、大气雾、环境遮蔽、辉光和曝光。每次调整都通过渲染图生效。关闭面板恢复进入前的表面和几何显示模式，保留选定的画质。允许看着分屏调节画质，分屏两边共用同一份画质设置。

## 让智能体操作

用 `node --conditions=crystal scripts/agent.mjs heliograph --write --debug` 建立暂停会话。查看 [MCP 连接方法](../../docs/agent.md#从-stdio-连接一个运行中的示例)。按需搜索 `survey.`，拿到操作说明和版本再调用。仅查询时去掉两项授权。

| 操作                               | 用途                                                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `survey.sound`                     | 查询当前听者、环境声层、解码字节数和分配失败次数。用 `audio.mix` 调节 `field` 组                      |
| `survey.weather`、`volumes.sample` | 查询研究机位置或指定世界坐标的天气强度、局部雾区和体积权重                                            |
| `survey.views`                     | 列出镜头名称、时长、时段和对应特性。传入 `id` 和 `progress` 可预览该机位的构图参数                    |
| `survey.chart`、`survey.trials`    | 读取六段航程和八项委托                                                                                |
| `survey.input`                     | 传入 `{"action":{"type":"launch"}}` 起飞。委托可用 `{"action":{"type":"track","site":"beacon"}}`      |
| `game.step`、`survey.state`        | 每次推进 1 至 600 步。锁定后发送 `{"action":{"type":"scan","down":true}}`，连接后再发送 `down: false` |
| `survey.ui`                        | 检查目标按钮、屏幕位置、图集占用及绘制批次                                                            |
| `survey.ground`、`survey.jump`     | 按 X 和 Z 查地形，调试时可以指定有净空的坐标与弧度航向。调试跳转会进入练习状态，无法写入玩家回放      |
| `survey.stats`、`gpu.preview`      | 检查当前视图的显存、可见实例、选簇量和小尺寸截图。使用 `resources.status` 核对整体预算                |

主线和委托都以 60 Hz 固定步推进。一次连接需按站点持续采样。不要在锁定前持续按住扫描。游戏暂停时可通过 `game.step` 推进，`gpu.preview` 只重绘。要保留运动矢量，使用 [`game.stepPreview`](../../docs/agent.md#检查一次真实的运动)。

向 `survey.input` 提交 `{"action":{"type":"scope"}}` 打开检查面板。面板打开时，`action.type` 可用 `previous`、`next`、`divide`，也可发送 `resolution`、`fog`、`ao`、`bloom` 和 `exposure` 切换选项。推进后用 `survey.ui` 读取 `scope`。在无需操作界面时，用 [`stage.inspect.set`](../../docs/view.md#用同一帧检查表面) 设置通道，用 `stage.inspect.stats` 复核。

### 从机坪检查远处的场景

在机坪或结算时，向 `survey.input` 发送 `{"action":{"type":"view","id":"scree","progress":0.5,"playing":false}}`。用 `game.step` 推进数步，待近处几何流入再观察。可将镜头改为 `market` 检查局部光照，或用 `freight` 检查运动。发送 `{"action":{"type":"tour"}}` 退出。

`survey.state` 报告飞机与任务，`tour` 给出镜头进度。`survey.views` 的单镜头预览按 16∶9 计算，`progress` 取 0 至 1。实际提交的镜头在 `survey.stats.observer`，可读取未抖动的列主序视图投影矩阵、视口像素、观察位置、时间及当地天气。手动时段与画幅会改变最终画面。需要单独查询机坪和远处天气时，把对应位置传给 `survey.weather`，其中时刻来自世界时钟。

### 在同一块岩壁上检查细节

调试会话中调用 `survey.jump` 并传入 `{"x":2164.5,"y":523.58,"z":8409.16,"heading":0.7025}`。再用 `survey.input` 发送 `{"action":{"type":"sun","preset":"noon"}}`。推进约三秒，连续呈现几帧，让几何页到达显存。按 K 后每次按左方括号，依次得到驻留、分页、簇。下图左上角是材质原貌。

| 最终画面                                                             | 驻留状态                                                        |
| -------------------------------------------------------------------- | --------------------------------------------------------------- |
| ![正午朝向盐湖的岩壁](../../docs/images/heliograph-field-shade.webp) | ![粗页与细节页](../../docs/images/heliograph-field-leaves.webp) |
| 几何分页                                                             | 几何簇                                                          |
| ![分页边界](../../docs/images/heliograph-field-pages.webp)           | ![几何簇边界](../../docs/images/heliograph-field-meshlets.webp) |

### 闸室的检修廊

F06 沿泄洪道穿过 1,420 米。接近大闸时加载检修廊、控制室、钢桩护岸、潮线与排水口。三道水流在世界空间中作抛物运动，接触水面时展开泡沫。灯带和风机靠材质表现。新增的四个固定碰撞体位于通道两侧。

| 从驾驶视角进闸                                               | 穿过检修廊                                                |
| ------------------------------------------------------------ | --------------------------------------------------------- |
| ![白天进闸](../../docs/images/heliograph-corridor.webp)      | ![穿过闸道](../../docs/images/heliograph-gallery.webp)    |
| ![检修廊下的泄水口](../../docs/images/heliograph-drain.webp) | ![夜晚穿闸](../../docs/images/heliograph-night-lock.webp) |

[夜间巡览镜头](../../docs/images/heliograph-blue-lock.webp)从水道中央穿过，便于比较湿墙、顶灯和水面反射。

### 流翠泽的迁徙季

[浅滩](oasis/README.md#过境火烈鸟)分布着 126 只火烈鸟，另有两群沿湖飞行。由南岸 (6039, 11890) 接近。相对水面高度低于 49 米时靠近栖息地，能看到它们蹬水、收腿、升空和落回湖面。鸟群参与水面倒影，未加入刚体碰撞。

| 南岸近景                                                | 越过岩塔                                                  |
| ------------------------------------------------------- | --------------------------------------------------------- |
| ![浅滩采食](../../docs/images/heliograph-flamingo.webp) | ![掠过湖区](../../docs/images/heliograph-migration.webp)  |
| ![湿地与鸟群](../../docs/images/heliograph-colony.webp) | ![日落编队](../../docs/images/heliograph-silhouette.webp) |

## 实景检查

已合并[七号航站](port/README.md)、[鸣沙海](erg/README.md)、[空运线](traffic/README.md)、[风门峡](gorge/README.md)、地形、水体、矿区、镜阵、[风暴脊](ridge/README.md)和研究机。[六站任务](survey/README.md)已接入[飞行物理](flight/README.md)，仪表、任务卡、地图和扫描界面由 WebGPU 绘制。用 `node examples/heliograph/test/basin.browser.mjs` 在本地临时目录构建画面测试。也会随 `pnpm test:browser` 执行。测试统一用 2560 × 1440 的原生画幅，比较从南岸到矿坑和太阳冠的切镜，再在东北山地同一位置比较云内和晴空。每次重置相机历史都会更新环境探针，避免暂停时保留前一地带的天空光。

| 系统                                            | 运行方式                                                                                          | 复核位置                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [高程与地表](terrain/README.md)                 | 一份高程同时支持 CPU 查询、GPU 地形和固定的投影几何。九层同心网格合计 917504 个三角形。           | `terrain.stats`、`terrain.ring`                       |
| [分区地表](terrain/README.md#分区落石)          | 大型岩壁保留碰撞位置，圆石和碎屑只在近景单元内生成。                                              | `partition.stats`、`partition.list`                   |
| [生态群落](flora/README.md)                     | 河口、坡面和高台分布棕榈、金合欢、杜松、龙舌兰、芦苇与荒漠灌草。仅作景物，飞行碰撞不含树冠。      | `survey.stats` 中的 `flora`                           |
| [采风站](erg/README.md)                         | E17 的浮台、塔基、输送廊和石门等使用 145 个静态碰撞盒。步行船、滑沙船、运输机和风帆作为动态景物。 | `ergColliders()`、`ergSite`                           |
| [空运与系留](traffic/README.md)                 | 四个货运地标、七条航线、补给站和浮标。近距离更新绞盘、旋翼、货梯和航灯，远处切换到简化网格。      | `trafficSites`、`courierAt()`                         |
| [尾流](wake/README.md)                          | 喷流、贴水飞行的浪花、下洗扬尘和接收信号的扫描波纹共享一批动态网格。                              | `survey.stats` 中的 `wake`                            |
| [虚拟几何](../../docs/virtual-geometry.md)      | 岩壁、圆石、碎石分别在 GPU 选页和间接绘制，视图和阴影使用不同的选簇结果。                         | `stage.geometry.stats`                                |
| [地形阴影](../../docs/clipmap.md)               | 全域 64 个投影分块，矿区加 16 个 8 米间距的细块。只向阴影传递。                                   | `terrain.shadows.stats`、`terrain.pit.stats`          |
| [稀疏阴影](../../docs/shadows.md)               | 跟随相机移动，最多驻留 96 页，每帧最多重画 12 页。                                                | `stage.shadows.stats`、`stage.shadows.probe`          |
| [地表遮蔽和沉积](../../docs/virtual-texture.md) | 根据像素足迹选择层级，缺页回退到父页，每帧最多上传四页。                                          | `terrain.relief.stats`、`terrain.relief.probe`        |
| [间接光](../../docs/irradiance-volume.md)       | 两个 Worker 用投影立体角积分烘焙九块 12 × 9 × 12 探针体积，每个探针保留六个方向。                 | `stage.irradiance.stats`、`stage.irradiance.sample`   |
| [局部反射](../../docs/environment.md)           | 以飞机为中心，在附近收集场站建筑的辐射亮度，六面各 128 × 128。水上只为反射绘制局部平面。          | `stage.local.stats`                                   |
| [区域天气](weather/README.md)                   | ECS 体积控制积雨云、沙尘和沿地表的薄雾。采矿设施按真实位置发尘，阴影与灯光参与散射。              | `survey.weather`、`volumes.stats`、`stage.fog.sample` |
| [空间声音](audio/README.md)                     | 镜头和机体共享听觉朝向，声部随观察点、地形和天气改变。                                            | `survey.sound`、`audio.mix`                           |
| [高空云层](../../docs/aerial-clouds.md)         | 全分辨率在场景深度前积分，允许穿云。日食同时改变直射光、雾和天空反射。                            | `stage.sky.stats`、`stage.clouds.stats`               |

### 画质、资源与声音

默认使用原生分辨率和反向 Z。**画面包含短暂的闪电**，系统要求减少动态效果时默认关闭。用 `?lightning=off` 关闭闪光并保留雷雨声。浏览器地址末尾可加 `?resolution=quality`，以三分之二边长渲染再用 TSR 重建。可组合 `motion=off`、`bounce=off`、`reflections=sky`，分别移除运动模糊、分区间接光和局部反射。渲染中可使用 `stage.graph.preview`、`stage.graph.select` 调整图。具体可用组合取决于已安装的模块和输入。浏览器不调用厂商原生超分库。

岩石默认走 GPU 选簇。`?geometry=classic` 取深度 4 的[固定网格](../../docs/streaming.md)，`?geometry=full` 取所有叶子，三种方式共用同一份校验目录。执行 `pnpm bench:examples heliograph --profile native --geometry compare`，用同一条飞行输入在第三段的山坡前比较 120 帧。固定精度模式不注册动态页操作。

按 V 开启[空间环境声](audio/README.md)，用 `?audio=off` 跳过整个混音器。全域巡览中听者跟随镜头。飞机的涡轮、悬停风扇、风声与贴水音量随飞行状态变化。场站有空间声源，扫描、脱锁、起降与碰撞读取 ECS 事件。风暴脊的双声道降雨随航速变化，雷声在声波以每秒 343 米追上飞机时从落点传来。[原声](audio/score.ts)用六组音型和合成音色，日食中心压低机体与环境声。执行 `node examples/heliograph/audio/test/mix.browser.mjs` 在浏览器中独立合成并检查整段双声道 PCM。

参数和材料通过[场景入口](basin.ts)组装。各区的 WGSL 片段只参与这个示例的编译。游戏不需要在线地图服务或外部材质服务器。

## 画面迭代记录

以下为同一套场景模块在 Chromium WebGPU 中渲染的 2560 × 1440 画面。静态机位预热八帧，保留时域累积和镜头原始视角，关闭 UI。机位图用于核对画面，游戏操作与录制另行验证。

1. 在 12 个地点检查全图。东侧山脊的一个镜头几乎看不见山峰。关闭云层的同机位对照确认原因是相机进入了云团。保留两种情况做深度测试。
2. 修复切镜时复用旧天空的探针缓存。日食同步削弱雾中环境光。修正后发现阴影中的塔体读不清。[湖面掠飞](../../docs/images/heliograph-flight.webp)、[晨曦](../../docs/images/heliograph-dawn.webp)、[斗轮](../../docs/images/heliograph-dig.webp)记录本轮地物的比例。
3. [日冕观测站](solar/README.md)为主环、支承结构和工作平台选择最多 30 盏局部灯。天空渐晴时曝光随全食平滑提升。下图从 [1104, 356, −7950] 看向 [1200, 548, −8750]，竖直视野为 0.606 弧度。两张均为全食，差别包括实灯、云量和曝光。
4. 将同一云场投到地面和体积雾，核对[开关前后](../../docs/sky.md#云影)的盐湖、矿坑、峡谷、入海口和南岸平台，并在云层上方验证直射光不被遮挡。
5. 增加三档[侵蚀纹理](terrain/README.md#风化细节)，在 16 个机位对照前后。远山与矿台保留更多沟壑，近地沙丘出现了过于整齐的横纹。
6. 把单组沙纹换成随地貌切换的长短风纹，调整岩壁接缝、山脊灰岩、雾色和高光。复查原机位并补两处飞行器视角。可查看[沙丘近景](../../docs/images/heliograph-sand.webp)。
7. 分区加载岩壁、圆石和碎石。圆石的法线噪声让远处的模型仍要提交 62474 个三角形。重新编译后，远景为 1712 个。检查 13 个航线视点和 21 个近景位置，发现碎石和岩壁跟地面的颜色相差太大。
8. 在落石周围成簇分布[细小碎屑](../../docs/images/heliograph-shale.webp)，调整[岩壁](../../docs/images/heliograph-scree.webp)走向，并按坡度、海拔、水位加上积尘、霜和湿痕。用贴近地面的高速镜头穿越分区边界。
9. 在 12 个视角检查[风暴脊进场](../../docs/images/heliograph-ridge.webp)、系留气球、吊舱和雷达。全食时单独核对[接收台照明](../../docs/images/heliograph-radar.webp)与航标。
10. 把[公铁桥](../../docs/images/heliograph-gorge.webp)接入全图，在 11 处对照桥上车流、[峡谷索道](../../docs/images/heliograph-cable.webp)、观测台和[全食](../../docs/images/heliograph-crosswind.webp)。用实际碰撞调整主航线，沿河通过桥底后再爬升。
11. 加入[机坪](../../docs/images/heliograph-stand.webp)、[贯通式机库](../../docs/images/heliograph-hangar.webp)和[起飞时收回的接驳臂](../../docs/images/heliograph-ascent.webp)。复核 15 处视角。合并 77 个机场碰撞盒后重新飞完六站。
12. 用 Jolt 飞行轨迹回看 52 个机位。检查[起飞](../../docs/images/heliograph-runway.webp)、[侧倾](../../docs/images/heliograph-lean.webp)、低空过桥和日全食。两档跟随镜头在 12 种画幅中检查翼尖、机鼻和滑橇。沿镜头臂每 0.46 米查询净空，区分地面、墙面和桥底。
13. 比较五个站的 30 种联动构图。飞机常和雷达、天线或太阳环重叠，矿区近景难以看清斗轮。
14. 在相同的站点比较 25 个新位置，保留仪器和飞行器之间的垂直距离，并让地标在镜头内完整出现。
15. 每站扫描成功后沿一条 147 步的轨迹移动，进出时重置时域历史。检查每条轨迹的起点、中段和终点。[盐湖](../../docs/images/heliograph-sync.webp)选在接收盘东南侧，[风暴脊](../../docs/images/heliograph-front.webp)从下方看向雷达。
16. 从低处对照矿井和峡谷的 12 组机位，遥测环的前缘开始可见，矿区翼尖仍被裁切。
17. 在桥塔和吊索间找出[飞机侧影](../../docs/images/heliograph-arch.webp)，并复核两处连续镜头的九个位置。
18. 降低矿区镜头并向左转，在[斗轮旁](../../docs/images/heliograph-wheel.webp)留出两翼的运动范围。
19. 在全图核对 20 个植被视角，含[飞越河口](../../docs/images/heliograph-delta.webp)、[棕榈林边缘](../../docs/images/heliograph-palms.webp)、[杜松](../../docs/images/heliograph-juniper.webp)和[龙舌兰](../../docs/images/heliograph-agave.webp)。这些机位中地块最多 549 个，变换用量最高 3,257,472 字节，单帧可见植株最多 4,579 株。用 310 米每秒的速度连续移动 144 帧，检查地表、分区、虚拟几何、虚拟纹理和阴影的缺页与预算。
20. 在 27 个机位保留环境探针和屏幕空间反射，检查[机库侧墙](../../docs/images/heliograph-depot-before.webp)和[桥底峡谷](../../docs/images/heliograph-river-before.webp)的暗部。没有额外的静态反弹和局部立方体反射。
21. 在相同机位加入间接光和局部反射。体积图集共 559,872 字节，保留一份可供 Agent 重新载入的 CPU 数据。每个区域的直接照度、反射率和几何均由场景近似指定。日冕站接收盘附近实测，近场采样结果原来对采样格数敏感，改用[面片投影积分](../../docs/lightmap.md#按投影立体角积分)。
22. 反射采集排除整块水面网格和专用投影模型，河口从 430,294 个三角形减到 2 个。原湖面仍由主视图渲染。合并稳定的岩石投影后复查 27 处，包括[机库侧墙](../../docs/images/heliograph-depot-after.webp)和[桥底峡谷](../../docs/images/heliograph-river-after.webp)。
23. 加入[系留飞艇](../../docs/images/heliograph-leviathan.webp)、[货梯](../../docs/images/heliograph-hoist.webp)、[南北风门](../../docs/images/heliograph-windgate.webp)和[东岸枢纽](../../docs/images/heliograph-harbor.webp)，实地复查 15 处机位。起飞区的货运物件由 162,320 个三角形降至 31,768 个，日冕站由 107,108 降至 6,336 个。物理 Worker 用 20,552 步走完原航线，无复位。
24. 加入[采风站](../../docs/images/heliograph-aeolian.webp)、[步行船](../../docs/images/heliograph-walker.webp)和[滑沙船](../../docs/images/heliograph-skiffs.webp)，复核 16 个机位，含[石门净空](../../docs/images/heliograph-passage.webp)和 E17 近景。现在第二站在实体甲板上接收信号，实测 20,553 步完成六站，累计 82,178 米。主航线共 45 个中途航标，本次命中 44 个。
25. 接入[尾流](wake/README.md)。固定机位在 2K 下轮换有机体和无机体的画面，检查停止发射后无残留，所有样本中溢出均为零。飞行物理测试与画面测试分别执行，`node examples/heliograph/flight/test/flight.browser.mjs` 可复跑六站轨迹。

26. 在实际游戏中复核六段航线的 2K 仪表、转场、锁定和日食。给地图添加可缩放地形与固定标记，区分镜头环视和地图点击。再沿原路回放输入并复核结算。
27. 增加四项空域委托，检查悬停、环绕、加速穿门和精降。接近飞艇、气象球和东港时镜头自动转向待观察目标，手动机位可独立调整。
28. 调整竖屏任务选择与飞行提示。复查手柄断开、扫描提前释放、视角切换、动态声场与隐藏仪表。用键盘完成 21,342 步主线，45 个航标中命中 44 个，零恢复，8,653 分。
29. 对照虚拟岩层与同一分块包的两种固定细节。在 16 个 2560 × 1440 机位上，关闭运动模糊，稳态后对全部 RGB 通道求绝对差，按 0 到 255 计。以全部叶子为参照，深度 4 固定网格平均差 0.0305，默认虚拟几何 0.0159。数值含场景背景，不代表岩体局部误差。

30. 在同一条飞行记录上比较盐湖、沙海、矿区、河谷与风暴脊的天空和地面散射。修改[鸣沙海](../../docs/images/heliograph-sandstorm.webp)的沙尘消光和云量。
31. 对照[全坑扬尘](../../docs/images/heliograph-pit-haze.webp)和[八个独立尘源](../../docs/images/heliograph-pit-work.webp)，在站台旁保留斗轮扬起的尘土，减轻其余区域的遮挡。
32. 换用风切云层，复查[仪器群和积雨云](../../docs/images/heliograph-gust.webp)与[扫描后的气象站](../../docs/images/heliograph-storm.webp)。六站飞行用时和成绩不变。
33. 在[七段航线](../../docs/profiling.md#飞行中的阴影与材质反馈)中比较两种阴影与材质反馈路径。复查 59 张同机位截图，尤其留意[返航穿过密集支架](../../docs/images/heliograph-return.webp)时的细阴影。
34. 从雷达站附近看七次放电，第一版的[雷道](../../docs/images/heliograph-channel.webp)在积雨云中突然截断，落点旁的雾过亮。
35. 用[局部发光的云层](../../docs/images/heliograph-charge.webp)衔接电弧，减低地表亮斑。复查[高速接近山脊](../../docs/images/heliograph-ridge-flash.webp)和[雷达背后的闪电](../../docs/images/heliograph-strike.webp)，关闭闪光后的 22 个飞行状态与原来相同。
36. WebGPU 在[高速穿雨](../../docs/images/heliograph-rain.webp)时沿相对速度展开雨线，悬停时恢复为下落的斜线。用 1,537 滴的非整数组验证尾组、倒带和位移。
37. 在 11 个固定机位对照[无水膜](../../docs/images/heliograph-dry.webp)和[首版积水](../../docs/images/heliograph-flooded.webp)。地面映出灯光，但拼缝周围有太多矩形水洼。
38. 改用不规则积水和双层涟漪，减弱标线上的反光，复查[06 号平台](../../docs/images/heliograph-puddles.webp)、[低空悬停](../../docs/images/heliograph-liftoff.webp)和[实机扫描](../../docs/images/heliograph-squall.webp)。

39. 在[起飞页](../../docs/images/heliograph-midnight.webp)加入两组控制。以同一组按键在 2560 × 1440 和 393 × 852 的起飞页切换时段和气象。让[时钟](weather/README.md#时段和天气)连续跨越午夜，比较中途改选和暂停重绘。初版午夜机坪仍留有日光反弹。
40. 在 34 处机位复查天黑后的照明。调整月光和烘焙强度，独立控制镜阵照明、日食机械和着陆灯。复测全程飞行和四项委托。用 52 张画面对照[日落](../../docs/images/heliograph-sundown.webp)、[镜阵](../../docs/images/heliograph-ember.webp)、[夜间接收站](../../docs/images/heliograph-stormwatch.webp)和[桥面灯光](../../docs/images/heliograph-lamplight.webp)。

复查发现启用环境探针时使用的间接照明函数没有收到衰减参数。已移到材质调用前统一计算，增加带清漆材质的 GPU 回归测试，重拍了这轮所有机位。下面的图和第 39、40 轮的链接均指向修订后画面。

41. [初版光帘](../../docs/images/heliograph-banding.webp)在斜视角处能看见等距横纹，紫色偏亮。把月光和云暂时关闭，隔离体积积分的误差。
42. 叠加按射线路径长度计算的[多级过滤](../../docs/images/heliograph-filtered.webp)。横纹退去，弧线的细条也过软。按每段光线横穿的距离补采样。
43. 调整[高度分色、褶皱与积分精度](../../docs/images/heliograph-curtain.webp)，复查 41 张画面，另对比 8 对湖畔机位。核对[透云](../../docs/images/heliograph-rays.webp)、[云海上空](../../docs/images/heliograph-magnetic.webp)和[观测站](../../docs/images/heliograph-nocturne.webp)的夜空。详见[夜航操作](weather/README.md#夜航)。

| [只保留月光与星空](../../docs/images/heliograph-moon.webp) | [同机位增加光帘](../../docs/images/heliograph-aurora.webp)  |
| ---------------------------------------------------------- | ----------------------------------------------------------- |
| ![接收盘前的月光](../../docs/images/heliograph-moon.webp)  | ![盐湖的极光反射](../../docs/images/heliograph-aurora.webp) |

| [正午](../../docs/images/heliograph-brine.webp)      | [日落](../../docs/images/heliograph-lakesunset.webp)  | [午夜](../../docs/images/heliograph-moonlake.webp)      |
| ---------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------- |
| ![盐湖浅滩](../../docs/images/heliograph-brine.webp) | ![夕照](../../docs/images/heliograph-lakesunset.webp) | ![月光倒影](../../docs/images/heliograph-moonlake.webp) |

| 第二轮                                                               | 第三轮                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------------------ |
| ![全食时只剩灯带和发光刻度](../../docs/images/heliograph-unlit.webp) | ![实灯照亮塔架和仪器](../../docs/images/heliograph-lit.webp) |

![观测站外围的定日镜阵列](../../docs/images/heliograph-field.webp)
44. 在起飞和飞行中加入机载分析。用同一份表面、运动与虚拟几何数据对照十个通道。单次推进后再抓图会丢失位移，改为直接捕获[推进时的画面](../../docs/images/heliograph-velocity.webp)。
45. 复查 393 × 852、852 × 393 和 2560 × 1440 下的按钮、分屏、背景对比度与[距离图例](../../docs/images/heliograph-range.webp)。完整航程后文字图集曾耗尽，现会清理旧帧并在原来的纹理内重新排布。
46. 沿第三段航线检查 14 个机位，再到南岸岩壁两侧悬停，比较午后、晨曦与[正午](../../docs/images/heliograph-field-shade.webp)。近看时分页与绘制簇的差别更容易分辨。
47. 在盐湖西部加入[主闸](../../docs/images/heliograph-floodgate.webp)、[空中街区](../../docs/images/heliograph-skywalk.webp)和拆船码头。保留岸边反射与开阔水面两个机位，分别确认局部建筑和两三角形水面的探针。
48. 让[重载车组](../../docs/images/heliograph-carriages.webp)在采矿和换热站往返，加入装矿、卸料、沿线信号与[日食装车灯](../../docs/images/heliograph-ore-loading.webp)。用行驶中机车的物理姿态验证禁止重叠传送。
49. 在西峡与盐湖加入跌水、分叉急流、雾滴与彩池。水花和岩壁共用主场景的光照与遮挡。对照夜间探针和屏幕反射，移除误作发光值传入的材质标记。
50. 用独立的[实例参数](../../docs/renderer.md)驱动扫描、翼片、粒子密度与机械动作，保留真实灯具的发光强度。对比同一处峡谷站的[原画面](../../docs/images/heliograph-vanes-before.webp)和[修正后的金属表面](../../docs/images/heliograph-vanes-after.webp)，再从上空检查[扫描光圈](../../docs/images/heliograph-vanes-live.webp)。实例仍占 96 字节。
51. 从水面到山坡拍摄九个住区机位，加入[拱街](../../docs/images/heliograph-ward-arches.webp)和[跨沟坡台](../../docs/images/heliograph-ward-steps.webp)，对照[日光下的百叶与外廊](../../docs/images/heliograph-ward-facade.webp)和[夜间分户灯光](../../docs/images/heliograph-ward-facadenight.webp)。
52. 从被动远观泄洪城改为可沿街穿过帆布、悬灯和木摊。按街区距离控制细部，测量六条飞行路线。反射探针平均三角形从 37,039 减至 16,365，GPU 整帧中位耗时仍约为 11 毫秒。
53. 加入[全域巡览](#全域巡览)。让世界分区跟随观测位置、机体留在原地。用[灯市法线](../../docs/images/heliograph-tour-diagnostic.webp)与[列车运动向量](../../docs/images/heliograph-tour-freight-motion.webp)验证巡览中的实时分析。
54. 沿全部路径检查地形、建筑和洞口净空。缩短泄洪道的暗段，重新选择雷达站的接近方向，移动列车覆盖进站、停车和出站。
55. 把[夜市](../../docs/images/heliograph-merchants.webp)镜头降到拱街路面上方。调整 13 个摊位的货架、柜台照明、招牌与支柱净空。
56. 将实体座舱接入 3D 场景和任务。保持仪表可读，调整锁定提示和触控区。过站动画结束后回到玩家选择的机位。
57. 合并六处高地湖泊。用真实飞行器检查近水加速、撞柱、复位、下洗与平台降落，在航图补上湖泊轮廓。
58. 从湖岸、空中和水面拍摄 54 个机位，复查低于地面的三个机位，改用有净空的路线。新增四条湿地巡览，调整仰角以完整展示泉口岩塔。
59. 增加南岸火烈鸟与两支过境编队。复查浅滩取食、逆光和贴近领鸟的画面。泄洪城步道上方的 44 面风旗读取场景风力。
60. 将委托扩展到两页。一次连续飞完八项，核验列车折返、制动、逐层曝光和计数，另在横竖触屏尺寸检查目标框与按钮。
61. 让巡览切换至沿途声场。用六站输入离线复现 48 kHz 双声道，核对峰值、声部占用和日食过渡。
62. 对比六处湖岸的旧版与新版。校正地形和水岸的三角形边界，减轻低处的三角形露沙和水深突变，补充波纹、泡沫和盐壳细节。
63. 沿闸道逐段检查，保持四十米以上的净空。对照进闸、水位、泄水和夜间反射，增加检修廊、风机和排水口。
64. 增加三处巡览视角。第一次检查发现观测机位靠近岸边障碍，伴飞镜头与第二只鸟过近。调整位置后检查整个迁飞轨道，同时核验每个镜头切换后的界面状态和听觉位置。
65. 逐帧回看全域短片，发现从列车切到盐湖北岸的三帧内看不到岩壁。改为从常驻碰撞数据提交近处岩壁，预算允许时用一页临时内存补齐圆石与碎屑。[复录对照](../../docs/game-captures.md#核对岩壁切镜)显示切镜首帧已经完整。另测静止时释放与重新取得预算，防止保留失去来源的投影。
66. 复查触屏飞控和手柄委托。让三个顶部按钮的图标中心与点击中心一致。用虚拟手柄从机坪翻到第二页，选择[闸道制停](../../docs/images/heliograph-pad-route.webp)，检查按住选择键时不会意外加力。
67. 在有窗口的 Chrome 中发现航图图标和文字消失。调整离屏画布的读回设置后[再拍同一页](../../docs/game-captures.md#桌面界面与实时回放)。示例集增加三种可选输入，可以直接看[夜航过闸](../../docs/images/heliograph-wall-replay.webp)、极光与八枚印章。
68. 按分区排查异色共面。拆开[矿区弯管](../../docs/game-captures.md#共面闪烁复核)，合并重复窗片，错开支架、刻度与栏杆的搭接面。机坪和沙丘站的倒角采用连续的材质投影。
69. 重做[南岸爬升段](../../docs/images/heliograph-departure.webp)的轮廓。砂岩、崩落的碎石和水下浅滩围出航道。调整浪面、反光、浅水颜色与逆光时的岩层明暗。将[潮汐门](#潮汐门)加入巡览和智能体镜头。
70. 重整[跑道](../../docs/images/heliograph-threshold.webp)进场灯、支撑与标线，补全推进器导流结构。调整[观察舱](../../docs/images/heliograph-panel.webp)仪表遮挡和材质缩小时的高光，复查[夜航](../../docs/images/heliograph-panel-night.webp)读数。
