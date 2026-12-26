# HR-07 尾流

机体和尾流共用 HR-07 的关节变换。双喷口会随悬停、俯仰和滚转偏转，翼尖凝结线由折叠翼的历史位置连成。近地扬尘、掠水飞沫和泡沫由 `@crystal/effects` 的粒子池推进。七号航站的甲板与跑道不会扬尘。

## 接入盆地

在 `surfaceWGSL` 的函数段保留一份 `worldNoiseWGSL`，在自定义材质正文中拼入 `wakeSurfaceWGSL`。使用变体 2050。无需新纹理、采样器或绑定组。

```ts
import { createWake, wakeSurfaceWGSL } from "./wake/index.ts";

const wake = scope.own(createWake(renderer, heightAt, memory));

// 透明尾流位于水面和场站之后、机体透明罩之前。
const effects = wake.update(eye, time, craftPose, resetHistory);
const batches = [...worldBatches, ...effects, ...(craftPose ? craft.batches : [])];
```

- `heightAt(x, z)` 返回以米为单位的原始地形高程。负高程表示水下，水面固定在 0 米。湖面原有的波法线响应继续由盐湖材质负责。
- `craftPose` 包含 `position`、`velocity`、`model`、`bank`、`throttle`、`boost`、`hover` 和 `scan`。位置、速度使用世界坐标，速度单位为米每秒。列主序矩阵与机体共用，翻滚角和可选俯仰角 `pitch` 使用弧度。其余控制量在 0 到 1 之间。扫描波纹由锁定进度驱动。
- `time` 使用游戏时间，单位为秒，和渲染帧使用同一时钟。航迹按 60 Hz 采样，缺失的中间位置线性插值。以同样的输入序列重放即可复现。相同时间、机位和姿态重复绘制会复用上传结果。
- 隐藏飞行器时省略 `craftPose`。切镜和传送时将第四个参数置为 `true` 一帧。时间倒退、超过 0.35 秒的跳变或超出飞行速度范围的大跨度位移也会清空历史。回放中途定位若要还原完整水痕，可预走最近 2.25 秒的航迹。
- 沿喷流轴展开透明几何，配合程序化明暗模拟喷流的冲击波与热气。该材质不会读取屏幕颜色做背景折射。

## 预算与复查

一个有序透明批次，不投射阴影。最多 150 个粒子和 256 个四边形，动态网格的顶点与索引共 55,296 字节。传入 `Memory` 后，粒子池和顶点暂存共登记 69,552 字节 RAM。实例数据和材质由渲染器单独记账。距离相机 245 米起淡出，480 米起停绘并释放航迹。退出时调用 `destroy()` 回收缓冲区，可重复调用。

`inspect()` 返回活动喷口数 `jets`，各效果的四边形计数 `vapor`、`dust`、`spray`、`ripples`、`scan`，总四边形数 `quads` 和粒子池累计丢弃数 `dropped`。

```sh
node --conditions=crystal --test 'examples/heliograph/wake/test/*.test.ts'
node examples/heliograph/wake/test/chart.browser.mjs
```
