# 峡谷瀑布与盐湖泉池

两处峡谷沿现有高程向水面投放七道瀑流。西侧四道瀑流的最高落差为 328.2 米，对岸有一条约 180 米长的溪谷。另一处三道瀑流的最高落差为 169 米。大湖西岛有泉水流过浅色石灰华台地，经一系列浅池汇入湖面。

## 接入

```ts
import { cascadeColliders, cascadeSurfaceWGSL, createCascade } from "./cascade/index.ts";
import { allowsCascadePlant } from "./cascade/placement.ts";

const cascade = scope.own(createCascade(renderer, heightAt, memory));
const hulls = cascadeColliders(heightAt);
const batches = cascade.update(eye, seconds, craftPosition);
```

- 在场景的自定义材质函数中声明一次 `worldNoiseWGSL`，把 `cascadeSurfaceWGSL` 追加到材质主体。使用 2300 到 2312 号变体，沿用已有绑定组。局部反射探针会读取实例自发光，材质分类通过变体传递。
- 在地形与湖面之后提交这些批次。帧时间与 `seconds` 使用同一个时钟。批次和实例会在下一次 `update` 时复用。可省略 `craftPosition` 来关闭低空吹拂效果。
- 把 `hulls` 加入 Jolt 的静态碰撞列表。当前高程下有 135 个大岩体盒，尺寸以米计，偏航角绕世界 Y 轴，以弧度计。植物、碎石和水花不参与刚体碰撞。溪水和浅池只改变可见表面，飞行控制仍使用原地形的高度。
- 为原有植被过滤条件追加 `&& allowsCascadePlant(x, z, radius)`。它只保留水道和短距离缓冲带的空隙，可以单独引入。
- 截断泉口或抬高汇流点的替代地形会跳过不匹配的水道。移除整个模块时同时移除植被过滤和静态盒。手动持有实例时调用 `cascade.destroy()`。

## 视觉和预算

水帘沿重力轨迹展开，水花使用固定种子和模拟时间。水雾虹彩取决于太阳、视点与水滴的夹角，弱光时消退。河床每隔约半米取样一次，沿水道累计行进时间。盐湖泉水写入深度，避免从上游看到多层下游水片。峡谷溪水保留透明混合。

静态岩体复用四种网格，投射固定阴影。水花、湿岩覆盖层和风动植物不刷新阴影页。瀑布和支流分别在 2800 米与 1680 米以外停止提交。水花仅在 1060 米内更新，336 个四边形共用一个 64,512 字节的 CPU 上传缓冲区。共享的 `Memory` 跟踪这个缓冲区，渲染器跟踪网格和材质的显存。视距剔除保留已上传资源，以便快速返回。

## 复验镜头

以下机位使用 2560 × 1440，时间 18 秒，垂直视场角以弧度计。先稳定相机和历史帧再取图。

| 画面     | 相机                      | 目标                      | 视场角 | 当地时间 |
| -------- | ------------------------- | ------------------------- | ------ | -------- |
| 西峡全景 | `[-11028.84,111,7853.42]` | `[-10812.16,142,7927.69]` | 1.12   | 12       |
| 黎明落水 | `[-10899.9,17,7880.13]`   | `[-10819.47,25,7907.6]`   | 0.91   | 7.4      |
| 急流近景 | `[-10841,5,7818]`         | `[-10840,5,7780]`         | 0.88   | 12 或 1  |
| 峡口三瀑 | `[-6402.31,56,5378.86]`   | `[-6411.1,61,5233.79]`    | 1.14   | 12       |
| 湖岛阶地 | `[2441.22,11,2844.17]`    | `[2502.96,4,2889.03]`     | 0.75   | 16       |
| 浅池俯飞 | `[2492.98,46,2884.49]`    | `[2514.5,11,2927.54]`     | 0.923  | 16       |
| 水雾色散 | `[-10811.57,25,7868.84]`  | `[-10823.36,7,7896.08]`   | 0.79   | 17       |

水雾色散的光学对照使用 `sky.sunDirection = [0.12, 0.7, -0.19]`。普通天气中虹彩随太阳方位移动。夜间急流镜头用于排查湿岩附近的异常反光。

```sh
node --conditions=crystal --test 'examples/heliograph/cascade/test/*.test.ts'
node examples/heliograph/cascade/test/check.browser.mjs
```

浏览器用真实高程和 WebGPU 验证彩虹的色序、夜间退色、流动、回拨后 RGBA 一致及卸载回收。小尺寸读回用于自动测试，画面验收使用上表的原生 2K 机位。

## 参考

峡壁渗水与岩壁植被参考美国国家公园管理局的[峡谷泉水调查](https://www.nps.gov/grca/learn/nature/seepspringstudy.htm)和[悬生花园](https://www.nps.gov/glca/learn/nature/hanginggardens.htm)。盐湖阶地借鉴 [Minerva Terrace](https://www.nps.gov/places/000/minerva-terrace.htm) 的干湿分层。水雾颜色参考美国国家气象局的[虹彩说明](https://www.weather.gov/fgz/Rainbow)，瀑布分层参考 SIGGRAPH 的 [InstaFalls](https://history.siggraph.org/wp-content/uploads/2022/09/2019-Talks-Vanopstal_InstaFalls.pdf)。全部网格与着色器在示例中生成。
