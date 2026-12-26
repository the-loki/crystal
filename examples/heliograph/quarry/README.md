# HELIOGRAPH 露天矿区

矿区以 `quarrySite = [-8620, 65, -5350]` 为井口基准，坐标和长度都用世界米。地形烘焙直接导入 `terrain.ts` 中的 `quarryHeight(x, z)`。12 级采台每级上升 25 米，外圈在半径 2800 至 3200 米间保持 365 米，供主地形向外过渡。盘山矿道双向通行，单程中心线长约 11.94 千米。

```ts
import { createQuarry, quarryColliders, quarrySurfaceWGSL } from "./quarry/index.ts";

const mine = scope.own(createQuarry(renderer, heightAt));
const hulls = quarryColliders();
const batches = mine.update(eye, time, active);
const lights = mine.lights();
```

创建渲染器时把 `quarrySurfaceWGSL` 加入场景材质程序，变体 1300 至 1305 分别绘制设备、路基、车载矿石、碎石、尾矿水面和堆料。`heightAt` 传入主场景实际地形采样函数，让车轮和建筑使用烘焙后的地面高度。

每帧先传入世界坐标视点、秒和 0 至 1 的扫描进度，再取灯组。扫描把井口的琥珀色导引环切换为蓝色扫光。3 台斗轮机、绞盘、双向 48 辆矿卡和沉淀池刮板按绝对时间更新，可复现指定时刻。批次和灯组会在下一帧复用。最多 12 盏近景聚光灯在 1380 米内按距离筛选，边界处逐渐减弱。远景保留自发光标识。

`quarryColliders()` 返回 187 个世界坐标静态盒。`size` 为全宽高深，`yaw` 是绕 Y 轴的弧度角。斗轮、门架、井塔、楼宇、管廊和堆料采用分段近似，留出通行洞口和井心上空。细缆、护栏及移动矿卡没有单独的碰撞体。井口中心的盖板顶面比井口基准高约 7 厘米。

`inspect()` 给出当前网格、材质和提交给渲染器的批次、实例、三角形数量。`bytes` 只统计上传的顶点与索引字节。距离裁剪逐级减少细节，在离井心 17.5 千米以外停止绘制。网格驻留至调用 `destroy()`，创建失败会清理已上传资源。

在仓库根目录运行下列命令验证几何、行车、净空、灯光、生命周期以及 WebGPU 扫描环的实际颜色变化。

```sh
node --conditions=crystal --test examples/heliograph/quarry/test/*.test.ts
node examples/heliograph/quarry/test/pit.browser.mjs
```
