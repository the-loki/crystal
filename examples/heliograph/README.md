# HELIOGRAPH · 日冕荒原

在同一张地图上飞越 32 × 32 公里的内陆盐盆。研究机 HR-07 从南岸起飞，沿低空航标穿过[盐湖](lagoon/README.md)，从[西侧露天矿](quarry/README.md)到北方太阳观测阵列。以米为单位，海拔零点为盐湖水面，北方为 −Z。外圈山体只延伸天际线，计入可探索面积的区域是 X 和 Z 各 −16000 至 +16000 米。

## 实景检查

已合并[七号航站](port/README.md)、[鸣沙海](erg/README.md)、[空运线](traffic/README.md)、[风门峡](gorge/README.md)、地形、水体、矿区、镜阵、[风暴脊](ridge/README.md)和研究机。[六站任务](survey/README.md)已接入[飞行物理](flight/README.md)，界面正在整合。用 `node examples/heliograph/test/basin.browser.mjs` 在本地临时目录构建画面测试。也会随 `pnpm test:browser` 执行。测试统一用 2560 × 1440 的原生画幅，比较从南岸到矿坑和太阳冠的切镜，再在东北山地同一位置比较云内和晴空。每次重置相机历史都会更新环境探针，避免暂停时保留前一地带的天空光。

| 系统                                            | 运行方式                                                                                          | 复核位置                                            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| [高程与地表](terrain/README.md)                 | 一份高程同时支持 CPU 查询、GPU 地形和固定的投影几何。九层同心网格合计 917504 个三角形。           | `terrain.stats`、`terrain.ring`                     |
| [分区地表](terrain/README.md#分区落石)          | 大型岩壁保留碰撞位置，圆石和碎屑只在近景单元内生成。                                              | `partition.stats`、`partition.list`                 |
| [生态群落](flora/README.md)                     | 河口、坡面和高台分布棕榈、金合欢、杜松、龙舌兰、芦苇与荒漠灌草。仅作景物，飞行碰撞不含树冠。      | `survey.stats` 中的 `flora`                         |
| [采风站](erg/README.md)                         | E17 的浮台、塔基、输送廊和石门等使用 145 个静态碰撞盒。步行船、滑沙船、运输机和风帆作为动态景物。 | `ergColliders()`、`ergSite`                         |
| [空运与系留](traffic/README.md)                 | 四个货运地标、七条航线、补给站和浮标。近距离更新绞盘、旋翼、货梯和航灯，远处切换到简化网格。      | `trafficSites`、`courierAt()`                       |
| [尾流](wake/README.md)                          | 喷流、贴水飞行的浪花、下洗扬尘和接收信号的扫描波纹共享一批动态网格。                              | `survey.stats` 中的 `wake`                          |
| [虚拟几何](../../docs/virtual-geometry.md)      | 岩壁、圆石、碎石分别在 GPU 选页和间接绘制，视图和阴影使用不同的选簇结果。                         | `stage.geometry.stats`                              |
| [地形阴影](../../docs/clipmap.md)               | 全域 64 个投影分块，矿区加 16 个 8 米间距的细块。只向阴影传递。                                   | `terrain.shadows.stats`、`terrain.pit.stats`        |
| [稀疏阴影](../../docs/shadows.md)               | 跟随相机移动，最多驻留 96 页，每帧最多重画 12 页。                                                | `stage.shadows.stats`、`stage.shadows.probe`        |
| [地表遮蔽和沉积](../../docs/virtual-texture.md) | 根据像素足迹选择层级，缺页回退到父页，每帧最多上传四页。                                          | `terrain.relief.stats`、`terrain.relief.probe`      |
| [间接光](../../docs/irradiance-volume.md)       | 两个 Worker 用投影立体角积分烘焙九块 12 × 9 × 12 探针体积，每个探针保留六个方向。                 | `stage.irradiance.stats`、`stage.irradiance.sample` |
| [局部反射](../../docs/environment.md)           | 以飞机为中心，在附近收集场站建筑的辐射亮度，六面各 128 × 128。水上只为反射绘制局部平面。          | `stage.local.stats`                                 |
| [高空云层](../../docs/aerial-clouds.md)         | 全分辨率在场景深度前积分，允许穿云。日食同时改变直射光、雾和天空反射。                            | `stage.sky.stats`、`stage.clouds.stats`             |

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

| 第二轮                                                               | 第三轮                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------------------ |
| ![全食时只剩灯带和发光刻度](../../docs/images/heliograph-unlit.webp) | ![实灯照亮塔架和仪器](../../docs/images/heliograph-lit.webp) |

![观测站外围的定日镜阵列](../../docs/images/heliograph-field.webp)
