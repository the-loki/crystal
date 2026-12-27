# 流翠泽

从停机坪向东南飞到 `[5272, 95, 10872]`，沿主池长轴向东北低飞。这里有六处独立闭合的洼地。西侧主池呈蓝绿色，东岸有玫红和赭橙两道盐滩，南侧有一座浅草甸湖。池色参考[大盐湖微生物和盐度的关系](https://learn.genetics.utah.edu/content/gsl/micro/)，仅作美术表达。几何、纹理与动画由本目录的程序生成，不加载外部素材。

## 接入

```ts
import { createWetland } from "./oasis/placement.ts";
import { createOasis, oasisSurfaceWGSL } from "./oasis/index.ts";

const wetland = scope.own(createWetland(heightAt, memory));
const oasis = scope.own(createOasis(renderer, wetland, memory));
const batches = oasis.update(eye, time, craft, wind, darkness);
```

- `heightAt` 输入原始地形，单位均为米。飞行与物理用 `wetland.heightAt`，另有 `wetland.levelAt(x,z)` 在干地返回 0。地形、材质、碰撞物和植被布置仍用原始高程。地面装饰过滤追加 `wetland.allowsPlant(x,z,radius)`，让出水面。
- 在场景自定义表面拼入 `oasisSurfaceWGSL`，函数区沿用主程序的 `worldNoiseWGSL`、`waterWGSL` 与 `rainRipplesWGSL`。变体 2500 为随气候变化的水面，2501 为盐壳和岸泥。水面写深度，参与原有光照、遮挡和屏幕空间反射。
- `time` 用场景秒数，`craft` 为可选世界坐标，`wind`、`darkness` 采用场景归一化值。返回的批次在下次调用时更新。释放时先销毁场景对象，再释放共享的水域索引。
- 西池直线飞行参考 `[4912, 77, 11104]` 至 `[5736, 77, 10472]`。全程水位 68 米，中心线两侧各 25 米均有超过 3 米水深。鸟瞰参考 `[4080, 592, 12100]` 朝 `[5460, 68, 10683]`。

## 范围和开销

使用原高程图的 8 米网格从六个泉眼泛洪。抵达索引边界的开放水体会整块撤销。当前高程图取得 45,471 个水下样点，按每格面积估算为 2.91 平方千米。真实岸缘由地形深度测试裁出。物理高度取原地形和水面的较高值，不含不超过 19 厘米的盐泥薄层与着色器波纹。

水域索引常驻 190,353 字节，构建时另用 761,412 字节队列。水面和盐岸分别为 97,116 及 67,830 个三角形，顶点和索引共 6,317,448 字节。超出湿地中心 12.9 千米时不提交批次。

## 验证

在仓库根目录执行。浏览器测试使用工程的 WebGPU 启动器，只访问本地页面和已入库的地形资产。

```sh
node --conditions=crystal --test 'examples/heliograph/oasis/test/*.test.ts'
node examples/heliograph/oasis/test/check.browser.mjs
```
