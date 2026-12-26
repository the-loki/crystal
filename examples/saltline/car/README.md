# 风切海岸 · 07 号车

车身和饰件由参数曲面生成。主车采用朱砂金属漆、哑金腰线与 NOVA 07 挡风条，驾驶室后方是带交叉撑杆的中置发动机。后保险杠保留单侧拖车环，尾灯两侧使用分段制动灯。车身、四轮、卡钳均以刚体矩阵驱动。玩法状态和碰撞仍由宿主的 ECS 与 Jolt 管理。

## 接入

```ts
import { transform } from "@crystal/geometry";
import { interpolateWheels } from "@crystal/physics";
import { SceneView } from "@crystal/view";
import { carRestHeight, carSurfaceWGSL, createCar, groupCars } from "./car/index.ts";

const view = new SceneView(device, format, {
  memory,
  surfaceWGSL: carSurfaceWGSL + roadSurfaceWGSL,
  sky,
  indirect: probe,
});
const player = createCar(view.renderer, { id: "player" });
const rival = createCar(view.renderer, {
  id: "azure",
  lod: "rival",
  paint: [0.02, 0.18, 0.71],
});
const batches = groupCars([player, rival]);
rival.update(transform([2.5, carRestHeight, 3]));

// 每次绘制前传入插值后的底盘矩阵和轮姿。
player.update(chassis, interpolateWheels(world, playerId, alpha), brake, boost);
view.render(encoder, target, { width, height, camera, batches, environment, shadows: true });

// 场景卸载时，先从绘制列表移除车辆。
player.destroy();
rival.destroy();
view.destroy();
```

- 车体坐标采用米，局部 +Z 向前、+X 向左、+Y 向上。底盘原点对应默认 Jolt 车身，平地静置预览使用 `transform([0, carRestHeight, 0])`。网格地面到车顶约 1.19 米，轴距 2.8 米，轮距 1.6 米，轮胎半径 0.35 米。
- `wheels` 依次为左前、右前、左后、右后轮的底盘局部 `{ position, rotation }`。四元数按 xyzw 排列。省略轮姿可复位到静置轮位。给车辆设置 `previousWheels` 后，用与底盘相同的 `alpha` 做[轮姿插值](../../../docs/physics.md#四轮车辆)。暂停时取 1，重开和救援的传送会清空插值历史。卡钳跟随轮轴转向，在底盘局部保持直立，适用于常规路面行驶。
- `brake`、`boost` 的 0 到 1 输入分别控制红灯与排气辐射强度，超范围值会钳制。车灯为表面自发光，照亮道路需宿主另加光源。驾驶员和发动机为静态展示。
- `paint` 使用线性 RGB。车体 WGSL 占用变体 300–319，可拼接到其他场景表面逻辑之前。更新天空和环境探针后再画车，车窗会随视角改变反射与透明度。玻璃关闭阴影投射，使用渲染器的有序透明混合，多层玻璃交叠属于近似。
- `id` 用于运动矢量跟踪。同场车辆应提供唯一且稳定的字符串或数字。切镜、重置或瞬移时调用宿主视图的 `reset()`。

## 绘制与资源

| 档位    | 每车三角形，含四轮 | 批次数 | 每档顶点与索引数据 |
| ------- | -----------------: | -----: | -----------------: |
| `hero`  |            439,378 |     13 |          15.04 MiB |
| `rival` |             54,074 |     10 |           1.99 MiB |

首次创建按档位生成与上传几何，同一渲染器下的同档车辆共享网格及材质。显存预算另计渲染器的实例、材质、运动历史和环境资源。建议在赛前按需创建。对手档保留简化的头盔、手套与方向盘，采用上扬的车色翼梢，省略机舱内件、纵向胎沟、蜂窝格栅及 07 号标志。

车门底色、机盖拉花和斜胎纹直接绘制到各自的曲面。细线按屏幕像素覆盖率过滤，涂层共用原有深度。轮圈金线与抛光唇边沿同一剖面成型。两侧车轮转动矩阵均保持右手系，右轮沿局部 Y 轴旋转半周安装，避免反写胎壁文字。

`car.batches` 可直接绘制单车。`groupCars(cars)` 将同一渲染器下共享的网格按实例合批，保留每车矩阵、漆色和灯光引用。仅在增删车或切换档位后重建分组，逐帧只调用各车的 `update`。每车的 `destroy()` 可重复调用，最后一个同档实例释放对应网格与材质。分组本身不持有额外的 GPU 资源。

在仓库根目录运行 `node --conditions=crystal --test 'examples/saltline/car/test/*.test.ts'` 检查几何、轮姿、合批和资源回收。
