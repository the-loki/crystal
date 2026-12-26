# 日冕荒原的地形

飞行范围为 X、Z 各 −16000 到 16000 米，总面积 1024 平方公里。高程图中心有 4097 × 4097 个间距 8 米的样本。可玩区外每侧另留 384 米缓冲和 128 列[渐疏单元](../../../docs/clipmap.md#保留地平线外的地形)，只用于延伸山脊和地平线。盐湖水位为 0 米。地图以米为单位，北方是 −Z。

## 地貌与采样

这是虚构的盆地。三块原始栅格来自 [USGS 3DEP](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) 的[约 10 米数字高程数据](https://data.usgs.gov/datacatalog/data/USGS%3A3a81321b-c153-416f-98b7-cc8e5f0e17c3)。仅使用公开的地形数据。没有使用卫星图或地图瓦片。地图上的比例、方向、水位和设施均经过重新设计。

| GeoTIFF                                                                                                          |    字节数 | SHA-256                                                            | 用途                 |
| ---------------------------------------------------------------------------------------------------------------- | --------: | ------------------------------------------------------------------ | -------------------- |
| [n37w113](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w113/USGS_13_n37w113.tif) | 423101708 | `850b9199cd6b0bb64df941d87616ce0d9c19a9da5f559f4738d72845335a2478` | 西南峡谷与支流       |
| [n37w118](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w118/USGS_13_n37w118.tif) | 450656192 | `c17fde79e5527071b0719261d341df08d24b262f28508be56c6508d7ede47f2f` | 北部、西侧和东部山地 |
| [n39w110](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n39w110/USGS_13_n39w110.tif) | 431583064 | `6844bd715ef6041ccda34cb87f9cd9e026553c3ab24bcb65e917235161f91d7d` | 高原台地和冲沟       |

[地貌合成](sculpt.ts)保留基岩侵蚀和支流，切出河道与浅滩，重塑两座盐岛。东南部用多组风向和背风坡生成沙丘。西北侧采用[矿台和连续坡道](../quarry/terrain.ts)的解析高度。北侧观测站周围半径 2900 米的地面海拔 180 米，山口留出日食视线。南岸的起飞平台位于 `[2048, 512, 8480]`，前方地面向湖岸下降。

## 复核与重建

游戏只下载本地 `assets/basin.bin.gz`。整张 4353 × 4353 高程图按行扫描，根据左、上和左上三个样本预测高度，将误差的高低字节分开后压缩。低于 32 米的高度按 1/128 米存储，其余按 1/16 米存储。解码仅需一行额外历史，结果是 75794436 字节的 Float32 高度。CPU 和 GPU 各保留一份。

如需重烘，先在本地核对上述 GeoTIFF，再将各自第一波段原样导出为同名 `n37w113.f32`、`n37w118.f32`、`n39w110.f32`。每份都是左上角起始、10812 列、10812 行、小端、无头的单精度浮点数。不要重投影或裁掉边界。原始栅格不随仓库分发。

```sh
node --conditions=crystal examples/heliograph/terrain/bake.ts /path/to/verified/rasters
pnpm format
node --conditions=crystal --test 'examples/heliograph/test/*.test.ts'
```

烘焙先核对每块原始栅格的尺寸和摘要，随后更新压缩文件和[完整性清单](survey.ts)。测试从仓库内的压缩包重新取样，检查湖面与西侧河道的四邻域连通、日食通道、矿台精度与起飞区净空。
