# 程序化几何与相机

`@crystal/math` 提供向量、矩阵、变换、反向 Z 相机和相机轨迹，无运行时依赖。只需这些运算时可直接导入数学包。

`@crystal/geometry` 在数学包之上生成 CPU 网格，并保留原有相机和矩阵导出。将网格交给 `renderer.createMesh(data)` 即可绘制。让 ECS 持有位置、方向和玩法状态，网格按资源复用。静态建筑可按材质和空间分区合并，保留足够的剔除粒度。需要单独运动的物体共用网格，通过实例矩阵更新。

## 组合一座木门

```ts
import { camera, cylinder, merge, roundedBox, transform } from "@crystal/geometry";

const column = cylinder(0.16, 0.14, 3, 24, [0.48, 0.09, 0.04]);
const beam = roundedBox([4.2, 0.25, 0.36], 0.025, 2);
const gate = merge([
  { mesh: column, model: transform([-1.5, 1.5, 0]) },
  { mesh: column, model: transform([1.5, 1.5, 0]) },
  { mesh: beam, model: transform([0, 3, 0]), color: [0.24, 0.08, 0.03, 0.9] },
]);

const view = camera({
  position: [3, 2, 7],
  target: [0, 1.5, 0],
  aspect: 16 / 9,
  near: 0.1,
  far: 80,
});
```

把 `gate` 上传一次，`view` 直接用作帧的 `camera`。视口变化时更新宽高比。尺寸是全长，角度使用弧度。默认右手系，Y 轴向上，相机朝局部负 Z 方向。

## 网格约定

`MeshData.vertices` 为 `Float32Array`，每顶点 12 项，依次存位置 XYZ、单位法线 XYZ、UV、线性 RGB、间接光遮蔽系数 AO。`MeshData.indices` 为 `Uint32Array`，每三项组成一个三角形。局部正面沿法线观察为逆时针。

每个生成器的 `color` 均可省略，默认白色。支持线性 `[r,g,b]`、`[r,g,b,ao]` 或 `(u,v,position) => Color`。AO 在 0 至 1 之间，1 表示无遮挡。端盖使用独立的平面 UV。局部 UV 可以重复，若要烘焙全局灯光贴图，还需单独展开。

| 生成器                                                    | 尺寸和细分                                                                                                                               |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `box(size, color)`                                        | 原点居中，默认 `[1,1,1]`。六面使用独立法线。                                                                                             |
| `roundedBox(size, radius, subdivisions, color)`           | 沿边和角增加圆弧，保留原外尺寸。每侧圆角默认细分 2 段，半径最大为最短边的一半。                                                          |
| `plane(width, depth, color)`                              | 居中的 XZ 平面，法线朝上，默认宽深均为 1。                                                                                               |
| `sphere(radius, sides, rings, color)`                     | 半径默认 1，默认 32 个经度分段和 16 个纬度分段。                                                                                         |
| `cylinder(bottomRadius, topRadius, height, sides, color)` | 以 Y 为轴，底半径默认 1，顶半径默认等于底半径，高度默认 1，默认 32 边。                                                                  |
| `cone(radius, height, sides, color)`                      | 顶半径为零的圆柱，圆锥尖端朝上。                                                                                                         |
| `torus(radius, tubeRadius, sides, rings, color)`          | 环绕 Y 轴，默认大半径 1、小半径 0.2、48 个环向分段和 12 个管截面分段。                                                                   |
| `lathe(profile, sides, color)`                            | 从下到上给出 `[半径, y]` 轮廓，默认绕 Y 轴转 32 段。两端半径为 0 时闭合，内部相邻轮廓点重复一次可保留锐边。                              |
| `surface(uSteps, vSteps, point, color, normal)`           | 在单位方形采样 `point(u,v)`，自动用 U 切线叉乘 V 切线求法线。可提供 `normal(u,v,position)`。例如 `(u,v) => [u, u*u, -v]` 的法线朝上。    |
| `tube(path, radius, sides, color, capped)`                | 沿三维折线生成管道，默认 12 边和端盖。半径可为常数或按归一化弧长采样的函数，端点可收束到 0。首尾点相同时闭环并校正扭转，首尾半径需一致。 |

管道路径应避免连续重复点和原路折返。曲率过大时，减小半径或调整路径以避免自交。极点与尖端的零面积三角形会被略过。

## 矩阵和合并

- `quaternion(rotation)` 用与 `transform` 相同的顺序将 XYZ 欧拉角转换为 XYZW 单位四元数，也可将非零四元数归一化。给同一个模型设置渲染姿态和运动学碰撞体时可直接共用结果。
- `transform(position, rotation, scale)` 返回列主序 4×4 浮点矩阵。默认是单位矩阵。先缩放，再旋转，最后平移。`scale` 接受标量或三轴系数。旋转接受依次绕 X、Y、Z 的欧拉角或 `[x,y,z,w]` 四元数。
- `multiply(parent, local)` 先对点施加 `local`，再施加 `parent`。`transformPoint(matrix, point)` 进行齐次除法，可用于对象到世界或世界到标准化设备坐标的映射。
- `bake(mesh, model, color)` 烘焙单个网格，`merge(parts)` 接受多项 `{mesh, model?, color?}`。两者生成新数组，保留 UV，颜色与 AO 逐项相乘。法线按逆转置方向归一化。镜像时翻转三角形绕序。烘焙要求非奇异的仿射矩阵。
- `lookAt(eye, target, up)` 生成视图矩阵，视线与上方向平行时自动替换参考轴。`perspective(fovY, aspect, near, far)` 与 `orthographic(left, right, bottom, top, near, far)` 使用[反向 Z](renderer.md#反向-z)，近面映射到 1，远面映射到 0。`camera` 封装透视相机，默认垂直视角 π/3、近面 0.1、远面 1000。将完整结果作为帧相机传入可启用[相机相对投影](renderer.md#反向-z)，可减少远离世界原点时近景边缘的晃动。

## 按时间取景

把眼睛、注视点、垂直视角与滚转写成关键帧，调用 `cameraPath` 生成一条镜头路径。路径本身无时钟，游戏、回放和调试器可以按同一时刻采样。

```ts
import { camera, cameraPath } from "@crystal/geometry";

const pass = cameraPath([
  { time: 0, position: [8, 3, 16], target: [0, 2, 0], fovY: 0.8 },
  { time: 4, position: [0, 5, 12], target: [0, 3, 0], fovY: 0.7, roll: 0.07 },
  { time: 9, position: [-8, 6, 6], target: [0, 2, 0], fovY: 0.6 },
]);

function observe(time: number, aspect: number) {
  return camera({ ...pass.sample(time % pass.duration), aspect, near: 0.1, far: 2000 });
}
```

至少给两个关键帧，时间从 0 严格递增。时间单位可选秒或模拟步，采样时保持一致。越界采样停在首尾。构造时复制输入。上例的末尾跳回起点是一次切镜，切镜时需在视图设置 `resetHistory`。

坐标逐轴使用保持单调的三次插值，在局部极值减速，镜头仍可能碰到关键帧之间的障碍。视角通过焦距的对数插值，滚转按传入的弧度连续插值。跨越一圈的镜头可使用超过 2π 的角度。视线垂直时换用负 Z 作为参考上方。眼睛和注视点在任何采样位置都不能重合，重合会抛出 `RangeError`。
