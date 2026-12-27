# 共享异步资产

`@crystal/resources/assets` 管理异步读取、解码和上传。宿主给内容分配稳定的 ID，再注册加载函数。多个场景、分区或预热请求使用同一 ID 时共享一次加载，每个调用方各持有一份租约。不同 ID 即使使用同一个函数也会分别加载。

## 从两份租约开始

```ts
import { Assets } from "@crystal/resources/assets";
import { Memory } from "@crystal/resources";

const memory = new Memory({ ram: 12 });
const assets = new Assets<Uint8Array>({ memory, maxLoads: 2 });
assets.register("palette", {
  staging: { ram: 8 },
  resident: { ram: 4 },
  async load({ signal }) {
    signal.throwIfAborted();
    const source = new Uint8Array([20, 40, 80, 255, 0, 0, 0, 0]);
    return source.slice(0, 4);
  },
});

const [a, b] = await Promise.all([assets.acquire("palette"), assets.acquire("palette")]);
console.log(a.value === b.value, memory.usage().ram); // true, { used: 4, peak: 12 }
a.release();
console.log(b.value[0]); // 20
b.release();
console.log(memory.status().count); // 0
assets.dispose();
```

最后一份租约释放后即可卸载。后续请求会重新调用加载函数。要跨场景保留同一份内容，用 `assets.prefetch(id)` 申请一份托管租约，完成后用 `assets.release(id)` 归还。对同一 ID 重复预热不会叠加引用。仅需同步创建及按空闲帧保留资源时，可直接使用 [Memory.asset](resources.md)。

## 给两个分区共享一扇门

下面的安装函数接收宿主的引擎、已有渲染器和一份本地 GLB。渲染器也应使用 `engine.resources`。两个相邻单元共用一次解析和网格上传，同一模型中的 PBR 材质和贴图也随模型租约共享。每个实例的位置、开关和动画时间可保留在各自的 ECS 组件上。

```ts
import { Assets } from "@crystal/resources/assets";
import { component, type Engine } from "@crystal/engine";
import { type LoadedGLB, loadGLB } from "@crystal/gltf";
import { Partition, source } from "@crystal/partition";
import type { Renderer } from "@crystal/renderer";

export const gate = component<{ cellX: number; model: LoadedGLB }>("gate");

export function installGates<Input>(engine: Engine<Input>, renderer: Renderer, bytes: Uint8Array) {
  const memory = engine.resources;
  const assets = new Assets<LoadedGLB>({ memory });
  assets.register("gate", {
    staging: { ram: bytes.byteLength },
    load({ signal, memory }) {
      signal.throwIfAborted();
      return loadGLB(bytes.slice(), { device: engine.surface.device, renderer, memory });
    },
    dispose(model) {
      model.destroy();
    },
  });

  const cells = new Partition({
    memory,
    cellSize: 8,
    cells: [
      { id: "left", x: 0, z: 0 },
      { id: "right", x: 1, z: 0 },
    ],
    load: (_cell, signal) => assets.acquire("gate", signal),
    activate({ world, cell, create }, lease) {
      world.set(create(), gate, { cellX: cell.x * 8, model: lease.value });
    },
    release(lease) {
      lease.release();
    },
  });

  const player = engine.world.create();
  engine.world.set(player, source, { x: 8, z: 2, radius: 0, target: "active" });
  engine.use(assets).use(cells);
  return { player, assets, cells };
}
```

1. 在暂停的引擎上运行 `await engine.step(1)`，两个单元都命中边界。此时仍可通过 `cells.proxies()` 绘制远景。
2. 运行 `await cells.settle()` 和 `await engine.step(1)`，分区才把门加入同一 ECS 世界。`assets.stats().leases` 为 2。渲染系统可查询 `gate` 并复用批次的网格。给每个实体构建独立的实例矩阵。不要原地修改共享模型或让不同实体对同一个 `LoadedGLB` 调用不同时间的 `sample`。
3. 将加载源的 `x` 改为 10 再推进一步。左侧门卸载，右侧仍可使用同一个网格。移动到 20 再推进一步，两份租约都归还。需要确认 GPU 释放完成时再等待 `engine.surface.device.queue.onSubmittedWorkDone()`。
4. 卸载时先停止使用这些模型的绘制模块，再卸载分区和资产模块。执行 `await assets.settle()` 后再销毁加载器依赖的外部资源。销毁整个游戏时，插件会按安装的逆序释放。

这个例子登记的是加载时创建的输入副本。宿主原本持有的字节需自行管理。[GLB 导入器](gltf.md)和渲染器已登记解析、解码、网格、材质常量与贴图开销。分区清单只填写单元独占的成本，避免把共享模型重复计费。异步加载函数不应修改世界，游戏状态在[分区激活阶段](partition.md)更新。

## 预算、取消与错误

- 每项可选 `staging` 和 `resident` 都接受 `{ ram, vram }`，单位为字节。前者覆盖临时读取和解码，后者覆盖结果驻留。加载前先检查两者合计的峰值。由回调自行向同一个 `Memory` 登记的费用无需重复填写。若底层读取的大小不固定，宿主应约束输入并在扩大分配前检查预算。
- `maxLoads` 默认 4。不同 ID 按请求先后顺序启动。传给 `acquire(id, signal)` 的信号只取消这名等待者，最后一人离开时才通知底层加载器。排队中的请求不预留预算。已开始的工作即使忽略取消信号，仍占用名额和预算直至结束。迟到的结果会交给 `dispose`。同一 ID 的新请求等待旧任务及回收结束。
- 租约交付后由持有者调用 `lease.release()`，重复归还安全。托管预热、其他使用者或注册表本身都无法强制收回已交付给调用方的租约。归还后再次访问 `lease.value` 会报错。勿在租约外保留模型或数组。
- GPU 尚在使用宿主管理的资源时，可传 `lease.release(device.queue.onSubmittedWorkDone())`。所有使用者的等待结束后才调用 `dispose(value)`。该函数可以异步释放资源，完成前驻留预留计入 `pending`。清理失败会增加 `cleanupErrors`。注册表仍会归还预算，底层对象的清理需要宿主保证。
- 加载失败会把原始错误交给所有等待者，并释放预留。回调在抛错前创建的局部对象须自行清理。下一次 `acquire` 可重新尝试。也可用 `assets.retry(id)` 为失败项申请一次托管预热。分区通过 `acquire` 读取时遇到 `BudgetError` 会保留远景代理，并在后续更新自动重试。分区自身进入失败状态时还要通过 `cells.retry(cellId)` 重新请求该格。
- `assets.dispose()` 拒绝等待者，取消在途加载，释放托管租约，阻止新增请求。用 `await assets.settle()` 等待已启动的加载和清理。尚未归还的应用租约仍由各持有者负责。用 `stats()` 检查计数，用 `list({ after, limit })` 按注册顺序分页，`after` 使用上一页最后一项的 `cursor`。

## 允许 Agent 检查和预热

```ts
import { assetOperations } from "@crystal/resources/assets/agent";

engine.use({
  name: "asset-inspection",
  requires: ["assets"],
  systems: [],
  operations: assetOperations(assets, ["gate"]),
});
```

主入口不会引入 Agent 或 GLB。使用可选子入口需要 `@crystal/agent`。省略第二个参数时只提供诊断。需要管理预热时显式列出允许的内容 ID，确保其加载器只访问宿主授权的来源。操作参数不接受 URL、字节或可执行的加载函数。卸载诊断前，归还不再需要的托管预热。

| 操作              | 权限  | 行为                                                                                                                          |
| ----------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------- |
| `assets.stats`    | read  | 查看排队、加载、等待者、租约、托管预热、失败、取消和回收计数。                                                                |
| `assets.list`     | debug | 每页默认 32 项，最多 128 项。返回 ID、尝试次数、资源状态及声明成本。失败仅显示 `budget` 或 `load`，不传递原始异常和资产内容。 |
| `assets.prefetch` | write | 为允许的 ID 发起一次预热。                                                                                                    |
| `assets.retry`    | write | 为允许的失败项发起新一次预热。                                                                                                |
| `assets.release`  | write | 取消或归还该 ID 的托管预热，应用租约继续有效。                                                                                |

三个写操作均接收 `{ id }` 并立即返回 `{ changed }`。状态有变化仅说明请求已受理，最终结果查看 `assets.list`。操作目录和调用方式见 [Agent 接口](agent.md)。
