# 空间体积与局部后处理

`@crystal/volumes` 用同一组 ECS 组件描述区域。相机可以在房门外先看到柔和的辉光过渡，玩家实际跨进门时才触发剧情。前者按位置混合数值，后者由固定步进的 `late` 阶段检测。这种区分参考 [UE5 空间体积与触发区](https://dev.epicgames.com/documentation/en-us/unreal-engine/volume-actors-in-unreal-engine)。

## 创建两个重叠区域

下面的例子可直接在没有 GPU 的环境运行。全局体积提供基础辉光与雾密度，局部球体覆盖这两个值。玩家的横坐标通过游戏输入写入探针，重放时接收同样的事件。

```ts
import { Game } from "@crystal/core";
import { Memory } from "@crystal/resources";
import { crossing, probe, volume, Volumes } from "@crystal/volumes";

const game = new Game<number>();
const { world } = game;
const zones = new Volumes(world, { memory: new Memory() });
const room = world.create();
const player = world.create();
world.set(world.create(), volume, {
  shape: { type: "global" },
  post: { bloom: 0.1 },
  params: { density: 0.01 },
});
world.set(room, volume, {
  shape: { type: "sphere", center: [0, 0, 0], radius: 2 },
  priority: 1,
  blendRadius: 2,
  post: { bloom: 0.7 },
  params: { density: 0.05 },
});
world.set(player, probe, { position: [4, 0, 0] });
game.use(zones).use({
  name: "room",
  requires: ["volumes"],
  systems: [
    {
      phase: "update",
      run({ inputs }) {
        for (const x of inputs) world.set(player, probe, { position: [x, 0, 0] });
      },
    },
    {
      phase: "late",
      run({ events }) {
        for (const { value } of events.read(crossing)) {
          if (value.volume === room && value.probe === player) console.log(value.type);
        }
      },
    },
  ],
});

zones.sync();
const sample = zones.sample([3, 0, 0], { hdr: true });
console.log(sample.post.bloom, sample.params.density); // 约 0.4 和 0.03
game.send(2);
await game.step(); // enter
game.send(3);
await game.step(); // leave
await game.dispose();
```

`new Volumes(engine.world, { memory: engine.resources, spatial })` 也可直接交给 `engine.use`。初始化后要先画一帧时调用一次 `zones.sync()`。它刷新几何和参数，保留上次模拟的重叠记录，不会生成事件。挂载后每个固定步自动同步。手动管理的实例用完调用 `zones.dispose()`，游戏管理的实例随游戏释放。实体和传入的 [Spatial](spatial.md) 归宿主管理。

## 几何约定

`VolumeShape` 使用右手坐标、Y 轴朝上。包从 [geometry](geometry.md) 导出相同的 `Vec3` 和 `Quat` 类型。所有坐标必须有限，半径与各轴半尺寸都大于零。

| type      | 字段                             | 含义                                   |
| --------- | -------------------------------- | -------------------------------------- |
| `global`  | 无                               | 覆盖整个世界，任意位置距离为负无穷     |
| `sphere`  | `center, radius`                 | 球心和半径                             |
| `box`     | `center, halfExtents, rotation?` | 局部三轴半尺寸，默认轴对齐             |
| `capsule` | `a, b, radius`                   | 两端半球球心与半径，端点重合时等价于球 |

盒子的 `rotation` 是按 `[x,y,z,w]` 排列的非零四元数，将盒子局部轴转到所在坐标系。没有空间绑定时，形状和探针的 `position` 都在世界坐标中。传入 `spatial` 后，带 `local` 组件的实体使用自己的局部坐标，探针默认位于局部原点。组件在同步时沿父链变换到世界空间，隐藏或失去父级的实体暂不参与计算。

球体和胶囊只接受等比缩放。盒子可以镜像或按轴缩放，但变换后的三轴须保持正交。父级非均匀缩放叠加局部旋转可能引入剪切，遇到剪切或退化尺寸会抛出错误。过渡带 `blendRadius` 始终使用世界单位。

`volumeDistance(shape, point)` 计算有符号欧氏距离，内部为负，表面为零。独立使用 `volumeWeight(value, point)` 可直接获取该点的后处理权重。调用者需要保证形状和点在同一坐标系。批量查询使用 `zones.sample`，形状仅在同步时验证。

## 把结果交给渲染器

沿用 [UE5 后处理体积](https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-effects-in-unreal-engine) 的优先级、混合半径、权重和全局范围。体积内部及边界使用完整 `weight`，默认 1，可设为 0 至 1。在表面外距离 `d` 处，权重按 `weight × (1 − d / blendRadius)` 线性降到零。半径默认 0，出界就不再生效。可对照 [Epic 的相机过渡示例](https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-materials-in-unreal-engine)。

每次采样从基础值开始，按 `priority` 从小到大混合，默认优先级 0。相同优先级按实体编号升序，后者在重叠处最后生效。每个体积只混合自己声明的字段。比如高优先级体积只写了辉光，低优先级提供的曝光仍会保留。`params` 可存自定义有限数值通道，参与混合的字段未提供基础值时从 0 开始。

```ts
const { post: settings, params } = zones.sample(camera.position, {
  hdr: true,
  post: { antialias: true, exposure: 1 },
  params: { density: 0.01 },
});
post.render(encoder, target, settings);
```

在 [PostProcessor](post.md) 已接收场景颜色后调用。基础参数遵循后处理器的默认值。采样选项 `hdr` 默认为 `false`，请和后处理器保持一致。开启后辉光阈值默认为 1，可覆盖为大于 1 的值。`antialias` 和 `upscale` 为基础开关，不参与区域插值。

相机采样改变整帧后处理。需要在画面中看见一团局部雾时，渲染器可从 `zones.entries()` 读取已启用、可见、按混合顺序排列的世界空间形状和 `params`，在视线经过的空间内计算散射。数值通道的物理单位和渲染方式由消费方决定。`entries()` 返回借用的快照，请只读使用，每次同步后重新获取。

## 触发与回放

为要跟踪的实体挂载 `probe`。首次位于体积内或边界上时触发一次 `enter`，离开时触发一次 `leave`。全局体积同样产生进入事件。`blendRadius` 和 `weight` 只影响数值混合。禁用体积（`enabled: false`）、隐藏实体、移除组件或销毁任一端，都会在下一次模拟时产生对应的离开事件。此时事件中的编号可能已失效，读取组件前先检查实体是否存活。

探针在物理阶段之后按点检测，高速穿过狭窄区域且两次采样都在外面时可能漏过。需要连续碰撞时应由物理系统处理。每步先发出全部离开事件，再发出进入事件。两组各按探针编号、体积编号升序。放在 `volumes` 之后的 `late` 系统可在同一步读取 `events.read(crossing)`。要支持输入回放，按相同顺序创建实体，通过游戏输入和固定步系统修改组件。

## 预算与诊断

传入 [Memory](resources.md) 后，每个活跃体积估算保留 256 字节 RAM，每个自定义参数增加 32 字节，每对重叠增加 64 字节。这是长期保留的 JavaScript 数据估算，未包括临时数组、ECS 组件、外部引用或 GPU 纹理。新增记录超出预算时抛出 `BudgetError`，保留上一份完整快照和重叠状态。释放预算后可再次同步。每次采样遍历全部活跃体积，触发检测逐一检查体积与探针的组合。大型地图宜通过[分区](partition.md)限制活跃区域。

可选的 Agent 适配器只提供只读操作。安装 `zones` 后再注册下面的模块。

```ts
import { volumeOperations } from "@crystal/volumes/agent";

engine.use({
  name: "volume-tools",
  requires: ["volumes"],
  systems: [],
  operations: volumeOperations(zones),
});
```

| 操作             | 权限    | 返回内容                                                                                                             |
| ---------------- | ------- | -------------------------------------------------------------------------------------------------------------------- |
| `volumes.stats`  | `read`  | 活跃体积数、探针组件数、重叠对数、估算字节数和关闭状态                                                               |
| `volumes.list`   | `debug` | 依混合顺序列出形状、编号、权重、优先级和混合半径。下一页用末项 `cursor` 作为 `after`，每页默认 32，最多 128          |
| `volumes.sample` | `debug` | 传入 `position` 和可选 `hdr`，返回默认基础值下的后处理结果、生效体积总数及前 64 项的编号和实际权重。诊断默认采样 HDR |

诊断只读最近的快照，不公开自定义参数。需要修改区域时，宿主可把已授权的输入操作映射到游戏命令。
