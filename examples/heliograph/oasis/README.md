# 流翠泽

从停机坪向东南飞到 `[5272, 95, 10872]`，沿主池长轴向东北低飞。这里有六处独立闭合的洼地。西侧主池呈蓝绿色，东岸有玫红和赭橙两道盐滩，南侧有一座浅草甸湖。池色参考[大盐湖微生物和盐度的关系](https://learn.genetics.utah.edu/content/gsl/micro/)，仅作美术表达。几何、纹理与动画由本目录的程序生成，不加载外部素材。

## 接入

```ts
import { createWetland } from "./oasis/placement.ts";
import { createOasis, oasisColliders, oasisSurfaceWGSL } from "./oasis/index.ts";

const wetland = scope.own(createWetland(heightAt, memory));
const oasis = scope.own(createOasis(renderer, wetland, memory));
const colliders = oasisColliders(wetland);
const batches = oasis.update(eye, time, craft, wind, darkness);
```

- `heightAt` 输入原始地形，单位均为米。飞行与物理用 `wetland.heightAt`，另有 `wetland.levelAt(x,z)` 在干地返回 0。地形、材质、碰撞物和植被布置仍用原始高程。地面装饰过滤追加 `wetland.allowsPlant(x,z,radius)`，让出水面。
- 在场景自定义表面拼入 `oasisSurfaceWGSL`，函数区沿用主程序的 `worldNoiseWGSL`、`waterWGSL` 与 `rainRipplesWGSL`。变体 2500 为随气候变化的水面，2501 为盐壳和岸泥，2502 为石灰华，2503 为棕榈。水面写深度，参与原有光照、遮挡和屏幕空间反射。
- `time` 用场景秒数，`craft` 为可选世界坐标，`wind`、`darkness` 采用场景归一化值。返回的批次在下次调用时更新。释放时先销毁场景对象，再释放共享的水域索引。
- 西池直线飞行参考 `[4912, 77, 11104]` 至 `[5736, 77, 10472]`。全程水位 68 米，中心线两侧各 25 米均有超过 3 米水深。鸟瞰参考 `[4080, 592, 12100]` 朝 `[5460, 68, 10683]`。

## 泉口岩塔

参考[加州州立公园的莫诺湖地质资料](https://www.parks.ca.gov/pages/514/files/MonoLakeFinalWebLayout2015.pdf#page=4)，按泉口簇生的形态设计六种不对称廓形和多孔表壳。主池岩塔高度做了戏剧化放大，借高低错落的剪影引导低空视线。近景参考 `[5260,83,10803]` 朝 `[5180,91,10761]`，午后顺光可见高处矿物沉积和水线处的暗色藻层。东侧盐池参考 `[8361,89,11108]` 朝 `[8304,72,11088]`。

把 `oasisColliders(wetland)` 并入飞行器的静态碰撞清单，复用现有分区激活。15 处泉口生成 453 块岩石，主要岩体分段使用 199 个旋转盒近似，尖顶收窄。水面以上不足 1.98 米的碎石不参与碰撞。飞行测试通过固定步进的 HR-07 实体检查助推穿越、撞柱与复位。

## 低地林带

沿三座低盐池的岸坡放置 770 株棕榈。树形参考[约书亚树国家公园的棕榈绿洲](https://www.nps.gov/jotr/learn/nature/oases.htm)。扇叶沿叶脉起褶，羽叶沿弯曲叶轴分叉，近景可见下垂的枯叶、果穗和环状树皮。使用四档细节，视距按树高和树种差异分散。树干在风中轻微偏斜，两个固定批次只负责影子。树干较粗的成株用 611 个窄盒近似，树冠和幼株可以穿过。西岸近景用 `[5016,75,11148]` 朝 `[5025,78,11213]`，下午三点半适合观察逆光叶片。

## 范围和开销

使用原高程图的 8 米网格从六个泉眼泛洪。抵达索引边界的开放水体会整块撤销。当前高程图取得 45,471 个水下样点，按每格面积估算为 2.91 平方千米。真实岸缘由地形深度测试裁出。物理高度取原地形和水面的较高值，不含不超过 19 厘米的盐泥薄层与着色器波纹。

水域索引常驻 190,353 字节，构建时另用 761,412 字节队列。水面和盐岸分别为 97,116 及 67,830 个三角形，顶点和索引共 6,317,448 字节。六个岩石批次共用 620,664 字节的模板，绘制 197,202 个三角形，固定投影变换。八套棕榈网格共 1,246,332 字节。静态投影与风动两套姿态矩阵占 98,560 字节。超出湿地中心 12.9 千米时不提交批次。

## 验证

在仓库根目录执行。浏览器测试使用工程的 WebGPU 启动器，只访问本地页面和已入库的地形资产。

```sh
node --conditions=crystal --test 'examples/heliograph/oasis/test/*.test.ts'
node examples/heliograph/oasis/test/check.browser.mjs
```
