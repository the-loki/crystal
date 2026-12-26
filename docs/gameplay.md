# 一次模拟如何推进

游戏状态只存于 ECS 世界。每次固定时长的逻辑更新称为**模拟步**，其序号是 `tick`。在 60 Hz 的世界里，`tick = 120` 表示模拟时间到达第 2 秒。屏幕帧率可以不同。输入、物理和事件按同一序号关联。

1. `game.send(input)` 复制一条外部输入。键盘、触摸与智能体共享这个队列。系统内部用事件传递事实。
2. `await game.advance(seconds)` 累积墙钟时间，每次最多推进 `maxSteps` 步，默认 5。结果中的 `dropped` 是为防止过载而放弃的完整步数，`alpha` 是剩余时间占一步的比例。暂停时忽略新时间，调试可显式使用 `await game.step()`。
3. 每步按 `input → update → physics → late` 执行系统。同阶段按插件安装顺序执行。异步系统返回 Promise，调度器等待完成后再执行下一系统。所有系统成功后才递增游戏的已完成模拟步序号。输入仅出现在本次推进的第一步。用 `requires` 声明安装前提，卸载时逆序释放插件。
4. ECS 组件保存需要跨步保留的状态。当前步的事件在系统之间传递。渲染和界面读取已经更新的组件。某次屏幕刷新若推进多步，最后一帧仍能得到累计分数。

访问确定挂载的组件可调用 `world.require(id, component)`。缺失时错误会带上组件名和实体 ID，值为 `undefined` 的标记组件仍算存在。允许缺失时用 `world.get` 取得 `Optional<T>`，只关心有无时用 `world.has`。

## 从碰撞到计分

```ts
import { Game, component, event } from "@crystal/core";

const score = component<{ points: number }>("score");
const hit = event<{ target: number; points: number }>("hit");
const game = new Game<{ target: number }>({ hz: 60, seed: 11 });
const round = game.world.create();
game.world.set(round, score, { points: 0 });

game.use({
  name: "round",
  systems: [
    {
      phase: "physics",
      run({ inputs, events }) {
        for (const { target } of inputs) events.emit(hit, { target, points: 10 });
      },
    },
    {
      phase: "late",
      run({ world, events }) {
        for (const { value } of events.read(hit)) world.singleton(score).points += value.points;
      },
    },
  ],
});
game.send({ target: round });
await game.step();
console.log(game.world.singleton(score).points); // 10
```

事件批次只存在于一次模拟步内。事件按写入顺序获得 `sequence`，同一批共享 `tick`。每次读取返回独立快照，读取不消费事件。先写后读，重复读取同一批会看到同一事件。多个读者可以独立处理一次命中。步结束时清空载荷，`game.inspect().events` 只保留最后一次的名称与数量。要跨步保存信息，应将其写入组件。输入和事件需要可结构化复制。

## 查询与结构变更

用 `world.has(id, type)` 判断实体是否带有某组件。对于 `component<void>` 这样的标签，`get` 可能在组件存在时也返回 `undefined`。`has` 只检查已有存储，无需创建组件表。可为需要公开的组件注册[按实体读取的操作](agent.md#选择可查看的组件和可提交的输入)。

`world.query(position, velocity)` 创建可复用查询。调用 `.each((id, p, v) => ...)` 只遍历同时拥有两个组件的实体。`.size` 给出当前匹配数。系统可以原地改组件字段，结构变更使用 `world.defer(() => world.destroy(id))`。最外层查询正常返回后按提交顺序执行；遍历抛错会丢弃其尚未提交的变更，不撤销已写入的字段。实体 ID 只在所属世界有意义，世界内不复用。

查询缓存组件列的行号，结构变化时重建，替换组件值无须重建。两个组件的查询每个候选实体最多缓存两个 32 位行号。不要为每个实体单独建查询。

`world.clear()` 批量清空所有实体和组件值。既有查询会刷新结果，随后创建的实体使用新 ID。该操作不会重置模拟时钟或重新初始化插件。若要单独卸载关卡，只销毁该关卡拥有的实体。

## 卸载与销毁

卸载单个插件时先执行 `await game.unuse(name)`，等它的异步清理完成后再换入新插件。清理期间直接使用 `Game` 推进模拟、变更调度或开始录制都会被拒绝。插件应在自己的 `dispose` 中清理所拥有的实体、外部资源和监听器。

`await game.dispose()` 等待已经开始的插件卸载，然后按安装逆序调用剩余插件的清理函数。插件可在此期间读取组件并保存进度。最后游戏清空世界和待处理输入。并发调用都会等到同一轮清理结束。即使某个插件清理失败，其他插件仍会清理，调用方最终收到 `AggregateError`。对于可取消的后台任务，仍按[资产](assets.md)和[分区](partition.md)各自的 `settle()` 契约等待外部工作结束。

## 回放

在全新游戏装好插件后调用 `const finish = game.record()`。完成模拟后取 `const tape = finish()`，在相同初始世界、相同插件顺序、种子和频率的全新游戏中调用 `await game.replay(tape)`。随机数来自系统参数 `random()`。回放按模拟步重放输入，不记录 GPU 缓冲和外部副作用，不保证不同物理构建或硬件逐位一致。系统抛错会暂停游戏，必要时从已知初始状态重建。

录制和 `game.inspect().events` 只发布成功结束的模拟步。若系统抛错，录像会截断在最后一次成功步。系统已经写入的组件不会回滚，即使此后再次推进，后续内容也不会写进这段录像。失败后请用新的世界复现。

回放开始前会复制所有已记录的输入。回放期间禁止 `game.send()`、再次启动模拟步或更改插件，等待物理 Worker 时也一样。结束或抛错后解除限制。用独立实例回放，或先暂停实时输入监听器。

默认不录制。`game.record({ maxTicks, maxInputs, accept })` 可限制录制的步数和输入数，默认分别为 36,000 和 16,384。可选的同步函数 `accept(inputs)` 只检查非空步的输入快照，应避免修改参数。超出任一上限、校验失败或回调抛错时，只保留此前完整的步，返回的录像带有 `truncated: true`。游戏继续运行。请调用一次 `finish()` 结束录制并解除插件变更限制。

## 查询实测

`pnpm bench` 在同一组对象上对照直接循环、双组件 ECS 查询与单监听器分发。每种规模预热 10 轮，采样 30 轮，每轮至少更新 10 万次，核对每个对象的结果。以下为一次本地 Node.js 24.14.0 测量的中位耗时，单位毫秒。

|  对象数 | 直接循环 | ECS 热查询 | 每个对象调用一个监听器 |
| ------: | -------: | ---------: | ---------------------: |
|   1,000 |   0.0010 |     0.0020 |                 0.0029 |
|  10,000 |   0.0091 |     0.0197 |                 0.0333 |
| 100,000 |   0.0989 |     0.2322 |                 1.0084 |

缓存前，10 万对象的相同 ECS 查询约 8.12 毫秒。主要成本来自每个对象的多次映射查找。热查询结果不包括改变组件组合后重建索引、GPU、物理或界面成本。直接循环和监听器只作为对照，游戏统一使用 ECS，事件仅用于碰撞等离散事实。
