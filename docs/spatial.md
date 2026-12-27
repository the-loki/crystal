# 在 ECS 中装配 3D 场景

`@crystal/spatial` 把同一 `World` 上的 `local` 与 `drawable` 组件整理成[渲染器](renderer.md)可直接使用的批次。父节点是实体 ID。玩法只读写组件，空间层只缓存计算结果。已有代码仍可自行构造 `Batch[]`。

## 让两个方块绕同一个支点旋转

下面的浏览器入口需要页面上有一个 `<canvas>`。两个方块共用一个网格，颜色各异，每步只更新支点。

```ts
import { createEngine } from "@crystal/engine";
import { box, camera } from "@crystal/geometry";
import { Renderer } from "@crystal/renderer";
import { local, Spatial, spawn } from "@crystal/spatial";

const canvas = document.querySelector("canvas");
if (!canvas) throw Error("Missing canvas");
const engine = await createEngine(canvas);
const { world, resources: memory, surface } = engine;
const renderer = new Renderer(surface.device, surface.format, { memory });
const scene = new Spatial(world, { memory });
const mesh = renderer.createMesh(box());
const parent = spawn(world);
const left = spawn(world, { parent, position: [-1, 0, 0] }, { mesh, tint: [1, 0.2, 0.1] });
const right = spawn(world, { parent, position: [1, 0, 0] }, { mesh, tint: [0.1, 0.6, 1] });

engine.use({
  name: "orbit",
  systems: [
    {
      phase: "update",
      run({ tick, dt }) {
        world.set(parent, local, { rotation: [0, tick * dt, 0] });
      },
    },
  ],
  draw({ encoder, view, width, height }) {
    const eye = camera({ position: [0, 2, 5], target: [0, 0, 0], aspect: width / height });
    renderer.render(encoder, view, { width, height, camera: eye, batches: scene.sync() });
  },
  dispose() {
    for (const id of [left, right, parent]) world.destroy(id);
    scene.dispose();
    mesh.destroy();
    renderer.destroy();
  },
});
engine.resize(800, 450, devicePixelRatio);
engine.start();
```

卸载时执行 `await engine.unuse("orbit")` 或 `await engine.dispose()`。若场景原本就有实体，可直接使用 `world.set(id, local, { parent }).set(id, drawable, { mesh })`。从空间包导入 `drawable`。在查询中创建或删除实体时用 `world.defer`。

## 坐标、可见性与所有权

- `local` 使用[几何包](geometry.md)的右手系，Y 轴朝上。`position` 默认为原点，`rotation` 接受 XYZ 欧拉角弧度或四元数 `[x, y, z, w]`，`scale` 为标量或三轴缩放，默认为 1。世界矩阵按父矩阵乘局部矩阵计算。保留旋转与非均匀缩放产生的剪切，渲染器按完整矩阵处理法线和裁剪。避免奇异变换，例如把某轴缩为零。隐藏用 `visible: false`。
- `scene.sync()` 同步整个世界，返回供本帧借用的批次数组。`scene.matrix(id)` 与 `scene.visible(id)` 读取上次同步的世界矩阵及继承可见性。前者可配合 `transformPoint` 求锚点，后者不包含 GPU 视锥剔除。需要保留矩阵时调用 `.slice()`，请勿修改返回值。
- 父节点隐藏时，子节点仍有世界矩阵。父实体被销毁或缺少 `local` 时，整条孤儿分支隐藏且矩阵为 `undefined`。重新指定有效父节点或移除 `parent` 后恢复。重新挂接保留局部变换。循环父链会使同步抛错并清空派生缓存，修复组件后可重试。
- `world.remove(id, drawable)` 只解除绘制。销毁父节点不会级联销毁子实体。模块应记录自己创建的实体，逐一销毁。[分区](partition.md)的激活回调使用 `ctx.create()` 再设置组件，方便分区管理整个单元的实体。移除引用后再释放网格、模型或资源租约。`scene.dispose()` 只清理桥接缓存和预算，可以重复调用。

## 材质、GLB 与更新成本

直接挂载网格时，可按实例设置线性 `tint`、`roughness`、`metallic` 和 `emissive`。同网格、同 `surface`、同一 `pbr` 材质对象、材质绑定、纹理视图、遮挡和投影选项的实例合并。传入 `{ batches }` 时，每个来源实例的模型矩阵左乘挂载实体的世界矩阵，材质沿用来源。可将 [GLB](gltf.md) 返回值直接作为第三个参数。

```ts
const model = await loadGLB(bytes, { device: surface.device, renderer, memory });
const first = spawn(world, { position: [1, 0, 0] }, model);
const second = spawn(world, { position: [-1, 0, 0] }, model);
```

两个挂载点共享网格与采样结果。对有动画的模型，在模拟系统内按固定步时间调用 `model.sample(0, tick * dt)`，下一次同步读取变动。调用 `model.reset()` 恢复初始姿态。使用[骨骼播放器](animation.md)时同一个模型只挂一个播放器。不同播放进度需独立的模型与变形网格。卸载两个实体后再调用 `model.destroy()`，通过[资产租约](assets.md)取得的模型由租约所有者释放。

每次同步扫描组件，按数值比较局部变换，只有变化节点和后代重新计算矩阵。稳定的批次和实例复用对象，批次版本不变时渲染器可跳过实例上传。自定义来源批次若声明 `revision`，变更实例数据时需同步递增该值。省略时每次同步都会重算。运动历史键包含实体 ID、来源批次下标和来源 `motionId` 或实例下标，重排来源时应提供稳定的 `motionId` 并保持批次顺序。

`scene.stats()` 返回实体、可见实例、批次总量，以及本次重新计算的实体矩阵数 `transformed` 和来源实例矩阵数 `composed`。调试上传量可在提交后读取 `await renderer.readStats()` 的 `uploadedBytes`。传递 `memory` 后，每个 `local` 和每个可见来源实例各预留 64 字节 RAM。直接网格复用实体矩阵。此预算只覆盖保留的矩阵载荷，JS 元数据、临时计算和 GPU 上传由各自环境或资源模块管理。预算不足会清空缓存、释放预留并抛出 `BudgetError`。

## 与物理、操作和回放配合

[Jolt](physics.md) 的 `pose` 位于世界空间。把动态刚体设为根，外观偏移和缩放放到子实体。在 `physicsSystem` 后的 `late` 阶段复制姿态。碰撞形状和 UI 坐标保持各自的约定。

```ts
const roots = world.query(pose, local);
function copyPhysicsRoots() {
  roots.each((_, body, target) => {
    if (target.parent !== undefined) throw Error("Physics pose requires a root");
    target.position = body.position;
    target.rotation = body.rotation;
  });
}
```

要移动刚体，使用物理命令。大世界应先在双精度坐标中算出相机相对根位置，再生成浮点矩阵，可用分区包的 `cameraRelative`。相机、灯光和阴影中心也需使用同一原点。

向 [Agent](agent.md) 暴露 `inspectComponent(world, local, ...)` 时仅投影允许公开的标量或向量。写操作用 `inputCommand` 校验范围并经 `send` 排队，由玩法系统在下一步更新组件。这样[录像](gameplay.md#回放)只需记录语义输入。回放要重建相同初始世界和外部资源。可运行的起重机测试演示了[授权、限幅和回放](../packages/world/spatial/test/actions.test.ts)。
