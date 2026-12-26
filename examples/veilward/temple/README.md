# 雨幕遗庭 · 时轮神殿

```ts
import { createGrove, floraSurfaceWGSL } from "@crystal/flora";
import { loadScenery } from "@crystal/scenery";
import { SceneView } from "@crystal/view";
import { templeAssets } from "./content.ts";
import { createTemple, templeSurfaceWGSL } from "./temple/index.ts";

const memory = engine.resources;
const view = new SceneView(device, format, {
  memory,
  surfaceWGSL: [templeSurfaceWGSL, floraSurfaceWGSL].join("\n"),
});
const art = await loadScenery(device, view.renderer, memory, templeAssets);
const temple = createTemple(view.renderer, art, { device, memory });
const grove = createGrove(view.renderer, temple.plants, {
  device,
  memory,
  wind: 0.38,
  detail: 0.78,
});

// 每个视图绘制前，用同一帧的相机位置和游戏秒数采样。
temple.update(eye, time);
const batches = [...temple.batches, ...grove.update(eye, time)];
view.render(encoder, target, { ...scene, time, batches });
```

宿主为英雄、敌人与其他表面追加各自的 WGSL 片段。建筑使用 700 至 711 号变体，依赖材质库中的 `blocks`、`floor`、`moss` 纹理。塔身、屋檐、托灯巨像、门阙和铜制时轮均用几何体生成。给 `temple.update(eye, time, storm)` 传入守时者的展翼比例，时轮铭文会由金变蓝，轮心侧转，外圈反向啮合。省略第三个参数时采用初始姿态。祈帆按顶端锚点摆动，瀑布从主水幕分出独立水流。灯晕随视点转动。场景将 `lanternPosts` 中的 24 个灯罩位置同时交给 Forward+ 实灯和铜灯模型。

第四个可选参数是三次放灯分别已过去的秒数。前庭封印、长桥封印与最后一击依次点亮两侧纸灯，每组 20 盏。传入 `[0, 0, 0]` 会让所有纸灯停在铜座上，重复取样会保留相同的摆动姿态。

沿引道前行时，双檐雨铃门遮住时轮中心，前殿一侧的朱漆回廊与对岸的开阔水景可用来辨向。穿过门楼后，左侧水轮、桥板和终殿星盘依次显露。终殿的残拱和刻碑位于战斗区外，中央保留通往时轮的视线。

- 门楼、回廊先写入深度，再绘制远处的层塔和时轮。保留种植点的次序可使相同种子的植被落在原位。
- 桥板、石片和铜饰共用步行面投下的阴影，缝隙露出下层地砖。薄饰件和落叶不参与阴影绘制。
- 水轮绕世界坐标 `[10.12, 2.63, 22.48]` 的横轴转动，转角为游戏秒数乘以 0.193 弧度。暂停和回放直接传入对应秒数，影像采集无需另行推进水轮。

## 尺度与取景

一单位为一米，+Y 朝上，前进方向为 +Z，角色左侧是 +X。以下区域的并集构成 y=0 的连续步行面。宿主负责碰撞边界、相机约束和游戏逻辑。

| 区域 | 平面范围                |
| ---- | ----------------------- |
| 引道 | z 从 −32 到 −10，半宽 6 |
| 前殿 | 圆心 (0, 0)，半径 16    |
| 大桥 | z 从 12 到 39，半宽 6   |
| 终殿 | 圆心 (0, 54)，半径 20   |

桥面与引道嵌入圆形场地的部分共用地面，中心通道的裂面、铜线和指针高度低于 0.02 米。推荐初始主角脚底 `[0, 0, -26]`，相机 `[-0.512, 2.491, -30.31]`，看向 `[0, 1.076, -20.87]`，垂直视角 0.878 弧度。远裁剪面需覆盖后方层塔。

## 生命周期

- `temple.plants` 包含建筑周边的种植点。外围森林可以与这些点合并，交给同一个 `createGrove` 管理细节层次。瀑布延伸到 y=−22 以下，水潭表面取 y=−21。每处分水口复用一层水幕与 19 股独立水流。顶点纵向纹理坐标表示归一化的飞行时间，材质实例的粗糙度与金属度通道分别传递下落时长的倒数和波纹相位。
- `temple.stats` 返回批次、实例、实例化三角形总数、原始顶点和索引字节数、种植点数。实际可见数量取决于取景与裁剪。渲染器负责网格显存，`memory` 另计去重的常驻实例矩阵。植被和共享纹理分别由树林和材质库计量。
- 按 `grove.destroy()`、`temple.destroy()`、`art.destroy()`、`view.destroy()` 顺序释放。建筑销毁时会清空批次与种植点，重复释放安全。传入的设备、纹理库与树林归宿主管理。

运行 `node --conditions=crystal --test 'examples/veilward/temple/test/*.test.ts'` 检查路面覆盖、镜头净空、时间采样、预算与清理。

## 穿过前殿

![石阶、飞檐和前庭灯光](../../../docs/images/veilward-court.webp)

门楼先写深度，层塔和时轮排在后面，后殿的大部分着色可以跳过。沿廊能看到水轮机械与反射，转身进入终殿时可以从斜侧看清环形结构、连桥与山崖。

| 水轮和木栈道                                             | 时轮和侧翼                                                        |
| -------------------------------------------------------- | ----------------------------------------------------------------- |
| ![水轮下的栈道](../../../docs/images/veilward-mill.webp) | ![终殿的战斗场地与山崖](../../../docs/images/veilward-clock.webp) |
