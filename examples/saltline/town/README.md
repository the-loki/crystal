# 风切海岸的山城

`createTown(renderer, { device, memory })` 一次生成三片山城。将 `townSurfaceWGSL` 和 `floraSurfaceWGSL` 拼入渲染器的 `surfaceWGSL`，将 `town.plants` 与海岸植物一起传给 `createGrove`。每帧先调用 `town.update(cameraPosition)`，再把 `town.batches` 放入场景。离场先销毁植被，再调用 `town.destroy()`。城镇只提供景观，赛车物理边界由赛道提供。

赛道里程和横向偏移以米计，左侧为正。起点山街覆盖 −60 至 206 米，过桥钟楼和广场位于 858 至 1120 米，终点酒店区从 1430 至 1990 米。右岸仅有低矮餐厅和观景台。`terrace(d, lane)` 返回裸地绝对高程，连接两侧 10 米路肩，向海每米降低 5 厘米，左山从 24 米起每隔 16 米抬高 7.2 米。`terrain.ts` 中的 `terracePoint` 在 119 米外沿世界 X 轴延展，避免内弯地形折叠。

起跑线前方 18.8 米处，两块相邻地基组成 AURORA 影院。双面立招用发光灯管描字，横向灯箱复用招牌图集。近处能看到玻璃售票亭、黄铜栏杆和海报，远景仅保留门廊与立面灯带。主菜单的初始镜头可同时观察灯箱与车漆的高光。

赛道 1655 米处，三块相邻地基组成带双铜顶、石拱廊和花箱阳台的里维埃拉酒店。上层街道保留松树、柏树和退让的前庭，台地在离赛道 152 米处结束。更高处的谷地由岸线网格生成，树林按实际三角形插值落地。

三档实例网格共用材质变体 600，近景保留铁栏、花箱、条纹棚和招牌。橱窗、石材、瓦片和喷泉波纹采用程序着色，室内和喷泉水流仅作视觉近似。传入设备时招牌图集占用 4 MiB，省略设备可无字预览几何。使用同一份 `Memory` 记录变换、图集与渲染器网格。常规建筑按 58、152、813 米分档，教堂与钟楼按 178、425、1520 米分档，离开各档时保留约 8.6% 距离缓冲。实例列表变动时才递增批次版本。

`town.stats` 的 `buildings` 包含露台，`near`、`mid`、`far` 与 `skipped` 反映 CPU 选档，`landmarks` 表示送绘地标数，`triangles` 包含街道和广场。最终可见数可按批次查询 `renderer.readStats()`。

在工作区根目录执行以下检查。审片脚本在独立临时目录生成 12 张图，使用简化台地和水面，便于单独检查建筑、遮挡、静止复画及预算回收。

```sh
node --conditions=crystal --test examples/saltline/town/test/*.test.ts
node examples/saltline/town/test/gallery.mjs
```
