# 世界分区

`@crystal/partition` 按 XZ 网格加载场景。一个 `Partition` 绑定一个 ECS 世界。角色、加载源、数据层和进度都在这个世界里。分区只管理请求、资源和它创建的实体 ID。

## 预热夜市并保留进度

```ts
import { component, Game } from "@crystal/core";
import { layer, Partition, source } from "@crystal/partition";
import { Memory } from "@crystal/resources";

const game = new Game();
const { world } = game;
const memory = new Memory({ ram: 4096 });
const stock = component<{ left: number }>("shop.stock");
const sold = component<Map<string, number>>("shop.sold");
const owner = world.create();
world.set(owner, sold, new Map());
world.set(owner, layer, { name: "night", enabled: true });
world.set(world.create(), source, { x: 5, z: 7, radius: 0, target: "warm" });

const stream = new Partition({
  cellSize: 32,
  cells: [{ id: "market", x: 0, z: 0, layer: "night", ram: 4 }],
  hysteresis: 4,
  memory,
  load(_cell, signal) {
    signal.throwIfAborted();
    return new Uint32Array([8]);
  },
  activate({ world, cell, create }, data) {
    const count = world.singleton(sold).get(cell.id) ?? 0;
    world.set(create(), stock, { left: data[0] - count });
  },
  save({ world, cell, entities }) {
    const item = world.get(entities[0], stock);
    if (item) world.singleton(sold).set(cell.id, 8 - item.left);
  },
});

game.use(stream);
await game.step();
await stream.settle();
world.singleton(source).target = "active";
await game.step();
world.singleton(stock).left--;
world.singleton(layer).enabled = false;
await game.step();
world.singleton(layer).enabled = true;
await game.step(2);
console.log(world.singleton(stock).left); // 7
await game.dispose();
await stream.settle();
```

使用 `Engine` 时传 `memory: engine.resources`，再用 `engine.use(stream)` 安装。把移动加载源的系统放在 `input` 阶段，或安排在分区之前的 `update` 阶段。

## 哪些单元会加载

- `cellSize` 为正的世界单位。每个单元有唯一的字符串 ID 和有符号整数网格坐标。单元左下角为 `[x * cellSize, 0, z * cellSize]`。同一坐标可以叠放多个不同 ID 的单元。
- 每个 `source` 以世界坐标和半径画一个圆。圆与单元的 XZ 闭矩形相交即命中，恰好在边界上的点可以命中两格。多个源分别取最高目标和最高 `priority`，默认优先级为 0。`warm` 只预热，`active` 还会创建实体。移除最后一个源会卸载。
- 已有请求在半径外增加 `hysteresis` 距离，默认 0。只进入这段缓冲区不会加载新格或把预热格升为激活格。
- 未指定数据层的单元始终可见。指定 `layer` 时至少有一个同名启用的组件才可见。关闭数据层会在下一次分区更新时撤下近景和远景，直接卸载。
- 每步计算单元与加载源的距离，再对待启动请求排序。费用随清单大小和源数量增长。清单创建后固定，适合提前分好格的关卡。

## 固定步、远景和资源

1. 每次 `update` 先统一计算目标。按 ID 顺序保存退出单元并销毁其实体，释放或取消不再需要的资源。
2. 按 ID 顺序同步激活已就绪单元。此时创建的实体可被同一步的 `physics` 和 `late` 系统使用。最后发起新请求，先处理激活，再处理预热。同目标按优先级降序，再按 ID 升序。每步最多启动 `maxLoads` 个，未结束的异步请求也占用名额，默认 4。
3. `load(cell, signal)` 返回资源或 Promise。同步返回也最早在下一步激活。异步回调只提交加载结果或回收陈旧资源。让加载器响应取消，避免在加载、释放和异步代码中修改世界。`settle()` 等待当前的加载和释放任务，后续仍需推进模拟步。不同运行的 I/O 完成时间可能不同。严格回放应预先准备资源，或记录并控制允许激活的步号。
4. `activate` 和 `save` 只接受同步回调。用上下文的 `create()` 生成单元实体，分区会在退出前把 ID 列表交给 `save`。在此处保存到常驻实体。已被玩法销毁的实体仍可能在列表中。激活异常会回滚经 `create()` 建立的实体，修改其他常驻实体需由调用方自行恢复。渲染和物理系统按组件接入，原生资源由宿主管理。
5. 宿主按 `stream.proxies()` 给出的单元 ID 绘制预制远景 HLOD。单元在加载、预热、失败和预算不足时保留远景，成功激活后才撤下。宿主自行处理视锥剔除和代理模型生成。远离原点时，可先用 `cameraRelative(cell, cellSize, [eyeX, eyeY, eyeZ])` 求单元原点对相机的偏移，再加局部顶点位置并写入浮点缓冲。使用仅含旋转的观察矩阵，避免重复减去相机平移。

`ram` 和 `vram` 是每格独占的预估字节数，省略视为 0。已由资源管理器跟踪的共享资产只需在加载时获取租约，避免重复计费。预算不足时优先使用可驱逐的空闲缓存。若回收预热内容可以腾出空间，激活请求还可以撤下低优先级预热单元。已激活单元受保护。若同步或异步 `load` 抛出资源包的 `BudgetError`，单元进入 `blocked`，后续更新自动重试。这也适用于通过 `Assets.acquire` 获取的共享资源。其他加载错误及安装失败通过 `stream.retry(id)` 或离开范围再进入重试。

`release(data, cell)` 在资源退出时调用一次。若返回 Promise，预算保留至其完成，适用于等待 GPU 队列。取消后即使旧请求晚到也只会回收资源。加载器忽略取消并一直挂起时，名额和预算也会一直保留。`game.unuse("partition")` 或销毁游戏时，同步保存进度、清理实体并发出取消信号。最后一个加载任务完成后，已销毁的分区会解除对宿主回调的引用。需要等待分区的外部释放时再调用 `await stream.settle()`。若加载器使用了共享资产注册表，另用 `await assets.settle()` 等待注册表中的迟到任务与释放工作。

## Agent 诊断

主入口只依赖核心和资源模块。安装 `@crystal/agent` 后可独立注册操作。

```ts
import { partitionOperations } from "@crystal/partition/agent";

engine.use({
  name: "partition-inspection",
  requires: ["partition"],
  systems: [],
  operations: partitionOperations(stream),
});
```

`partition.stats` 需要 `read` 权限，返回各状态计数、未结束加载、延迟释放、累计取消和最近的清理错误。`partition.list` 需要 `debug` 权限，按 ID 返回目标、当前状态、代理可见性、实体数及错误。传入上一页最后一项的 `cursor` 作为 `after`，`limit` 默认为 32，最大 128。两者也可直接通过 `stream.stats()` 和 `stream.list()` 调用。单独卸载分区前先卸载诊断模块。
