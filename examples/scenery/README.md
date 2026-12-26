# 本地场景素材

自然岩体、路面和石材来自 [Poly Haven](https://polyhaven.com/)，原素材依其[许可说明](https://polyhaven.com/license)为 [CC0](https://creativecommons.org/publicdomain/zero/1.0/)。以下为素材页。离线准备时使用[公开 API](https://github.com/Poly-Haven/Public-API/blob/master/ToS.md) 查询选定文件，带项目专用 User-Agent。游戏和构建过程仅访问仓库内的派生文件。

| 游戏     | 本地前缀 | 来源                                                                                                                                                                                                  |
| -------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 风切海岸 | cliff    | [Coastal Cliff 01](https://polyhaven.com/a/coastal_cliff_01)                                                                                                                                          |
| 风切海岸 | asphalt  | [Asphalt Track](https://polyhaven.com/a/asphalt_track)                                                                                                                                                |
| 风切海岸 | strata   | [Cliff Side](https://polyhaven.com/a/cliff_side)                                                                                                                                                      |
| 雨幕遗庭 | rocks    | [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01)                                                                                                                                          |
| 雨幕遗庭 | floor    | [Cobblestone Floor 001](https://polyhaven.com/a/cobblestone_floor_001)                                                                                                                                |
| 雨幕遗庭 | earth    | [Forrest Ground 01](https://polyhaven.com/a/forrest_ground_01)                                                                                                                                        |
| 雨幕遗庭 | blocks   | [Medieval Blocks 05](https://polyhaven.com/a/medieval_blocks_05)                                                                                                                                      |
| 雨幕遗庭 | moss     | [Mossy Sandstone](https://polyhaven.com/a/mossy_sandstone)                                                                                                                                            |
| 日冕荒原 | slab     | [Namaqualand Cliff 02](https://polyhaven.com/a/namaqualand_cliff_02)                                                                                                                                  |
| 日冕荒原 | talus    | [Boulder 01](https://polyhaven.com/a/boulder_01)                                                                                                                                                      |
| 日冕荒原 | shale    | [Rock 09](https://polyhaven.com/a/rock_09)                                                                                                                                                            |
| 日冕荒原 | ground   | [Cliff Side](https://polyhaven.com/a/cliff_side) · [Rock 08](https://polyhaven.com/a/rock_08) · [Dry Ground 01](https://polyhaven.com/a/dry_ground_01) · [Red Sand](https://polyhaven.com/a/red_sand) |

日冕荒原的[地形说明](../heliograph/terrain/README.md)记录了[源文件](../heliograph/sources.json)如何制成多层高程、流送的沉积数据、材质图集和几何簇。下列处理与复核步骤适用于风切海岸和雨幕遗庭。

## 海岛高程

风切海岸的山体由 [USGS 3DEP](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) 的[约 10 米数字高程数据](https://data.usgs.gov/datacatalog/data/USGS%3A3a81321b-c153-416f-98b7-cc8e5f0e17c3)加工而成。原始地形来自 [n37w118 瓦片](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w118/USGS_13_n37w118.tif)，长度与 SHA-256 记录在[海岸清单](../saltline/sources.json)。取 16 个不同的局部山峰，旋转、重采样并增强山脊。向岸线收低，沿边缘压到海平面下 3.5 米。每片为 113 × 113 的 8 位相对高度。游戏载入 118356 字节的 `ridges.bin.gz`，校验解压后用两个采样半径估算沟谷的环境遮蔽。网格上传后释放高度图。岛屿布局、尺寸、岸线和气候是虚构的。

## 处理与复核

- 上游文件的字节数和 SHA-256 指纹保存在[海岸清单](../saltline/sources.json)及[遗迹清单](../veilward/sources.json)。下载后先比对上游给出的文件长度和摘要，再独立记录 SHA-256。上游元数据和网页图片不随包分发。
- 只提取单个网格的坐标、法线、第一组 UV 和索引，去除原场景摆放、材质引用和外部地址。近景保留原三角形，位置精度为 1/4096 米，法线分量精度为 1/8192，UV 用 16 位归一化整数。对中远景按米制网格聚类顶点，以单元平均坐标焊接，按 UV 区间拆分，去除退化和重复三角形。岩壁三档分别为 461824、38577、3907 个三角形。文件为独立、带内嵌缓冲的 gzip 压缩 GLB。
- 从 Diffuse、OpenGL 法线与 ARM 文件导出 WebP。底色最长边 2048，法线最长边 1536，遮蔽、粗糙度和金属度共用一张最长边 768 的数据图。GPU 按三种用途分别[生成多级纹理](../../docs/textures.md)。仅游戏选用的贴图和模型会进入相应示例目录。
- 庭院地砖的 [ARM 原图](https://polyhaven.com/a/cobblestone_floor_001)红通道全为零。地砖保留绿色粗糙度，蓝色金属度设为零。红色环境可见度用同套 16 位高度图离线烘焙。对可平铺高度做 3×3 高斯平滑（σ 为 0.7），沿 24 个方位在 1 至 74 像素取样，记录各方向向上的最大斜率。归一化高度差减去 0.003 后乘 56，再除以水平像素距离。将负值钳制到 0，取各方向 `1 / (1 + 斜率²)` 的平均。缩至 768×768 后用 64 级红通道和步距 3 的绿通道，保存为无损 WebP。浏览器测试解码后检查亮面和接缝，防止黑色占位通道遮掉间接光。
- [海岸](../saltline/content.ts)与[遗迹](../veilward/content.ts)各自固定派生文件的大小、解包上限和 SHA-256。加载器限制同源、拒绝跳转、最多同时读取三个文件，通过浏览器完整性检查后才会解码。解包尺寸超出或少于声明值都会失败。解析完毕释放临时 CPU 数组。游戏拥有上传的网格和贴图，场景销毁时释放。长期保留量计入统一预算，下载缓存与驱动内部开销由浏览器管理。
- `pnpm test` 核对所有本地摘要并解析完整几何。`pnpm test:browser` 在临时目录启动只含这两组素材的服务，验证上传、错误完整性和中途取消后的内存释放。

## 流送几何

默认只读取当前游戏的 `.cgb` 目录、根块和 GPU 所需的细化块。目录用上方的游戏清单固定，再逐块核对大小和完整性。打包输入分别为本地的 `cliff.glb.gz` 和 `rocks.glb.gz`，按[虚拟几何构建步骤](../../docs/virtual-geometry.md)使用 1024 和 512 的叶簇三角形上限。两个场景的测试还会核对每个已提交块，并阻止启动时重复下载块或顺带下载 GLB。

切换 `?geometry=classic` 或 `?geometry=full` 时使用本地 GLB，无需加载块目录。这些对照数据计入本仓库和示例构建产物的磁盘大小。只部署虚拟几何路径时可以从对应的静态站点中去掉这两套对照数据。

## 共用的实机视图

两个大型示例从 `@crystal/scenery/stage` 导入 `createStage`。该入口组合现有的 `SceneView`、HDR 大气、环境探针、Forward+、屏幕空间反射、环境遮蔽、雾和时域重建。独立的素材入口仍可单独打包。每帧先更新光照输入，再执行视图的渲染图。天空以每秒 12 次跟随相机，环境探针每半秒重新滤波一次。手工换天会立即使缓存失效。原生分辨率是默认选项，按需选择较小的内部尺寸，界面始终在最终分辨率绘制。

`stage.operations()` 注册可搜索的 `stage.graph`、`stage.fog`、`stage.ao`、`stage.exposure`、`stage.tsr`、`stage.reflections`、`stage.lights`、`stage.sky` 和 `stage.probe` 操作。智能体可按需读取一块屏幕的时域采样或光照数据。天空和灯组的覆盖设置接受空对象来恢复该游戏的配置。画质设置和调试覆盖独立于游戏输入带。使用 `node scripts/scenery.browser.mjs` 验证读写操作和释放。

## 静态反弹光与画面调节

`@crystal/scenery/lighting` 通过两个本地 [Worker](../../docs/jobs.md) 烘焙[方向性光照分区](../../docs/irradiance-volume.md)。《风切海岸》的六段拱廊分别近似海面开口、路面、穹顶和石壁。《雨幕遗庭》为前庭、吊桥和日轮门准备三组返光。烘焙使用布置好的近似面片，移动物体按当前的世界位置与材质法线取样。改变太阳方向不会自动重烘。

烘焙完成后销毁工作线程。用 `jobs.stats` 核对完成数和释放状态，用 `stage.irradiance.stats` 检查当前驻留。授权的调试客户端可以对点和法线调用 `stage.irradiance.sample`。用 `stage.irradiance.configure` 将 `intensity` 设为 0 就能做同机位对照，传空对象还原。用 `stage.irradiance.sources` 列出允许重载的分区。卸载后再通过 `load` 指定原来的 `id` 和 `fade` 可恢复过渡。重载源以半精度保存在已计量的 CPU 缓存中。

两款游戏各自传入[电影调色](../../docs/film.md)参数，也可通过 `stage.grade.stats`、`stage.grade.set` 和 `stage.grade.reset` 实时调节。线性场景色经过时域处理、辉光和最终显示曲线后才画仪表或战斗界面。

传入当帧的 `sky` 可以驱动过境与天气。手动调试的天空覆盖仍有优先权。切镜重置历史时会使间接光探针同步失效。日食期间，当遮蔽比例变化时，每次天空更新也会刷新探针，并衰减雾中的环境光。用 `node scripts/scenery.browser.mjs` 可以对照暂停时的切镜与连续的静止帧。
