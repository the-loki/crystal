# 并行计算与任务预算

`@crystal/jobs` 让浏览器的专用 Worker 并行执行独立的 CPU 任务，例如[烘焙光照贴图](lightmap.md)、生成静态网格。构造任务池时不创建线程。只有提交任务时才加载宿主指定的同源模块。物理仿真继续由 [Jolt Worker](physics.md) 推进，玩法由[同一个 ECS 世界](gameplay.md)调度。

## 并行烘焙两个房间

把下面的 `bake-worker.ts` 作为独立浏览器 ESM 入口构建为 `bake-worker.js`，与主程序放在同一目录。每个任务调用现有的 `bakeLightmap`。只把尺寸和半精度像素移交主线程，因为 `sample` 函数无法结构化复制。

```ts
import { serve } from "@crystal/jobs/worker";
import { bakeLightmap, type BakeOptions } from "@crystal/lights/baked";

serve((input: BakeOptions) => {
  const { width, height, pixels } = bakeLightmap(input);
  return { value: { width, height, pixels }, transfer: [pixels.buffer] };
});
```

在主程序入口中给不同的房间提交独立任务。任务编号按受理顺序分配。两次烘焙可同时运行，`Promise.all` 的结果仍按提交顺序排列。

```ts
import { Jobs } from "@crystal/jobs";
import type { BakeOptions, Lightmap } from "@crystal/lights/baked";
import { Memory } from "@crystal/resources";

type Baked = Pick<Lightmap, "width" | "height" | "pixels">;
const memory = new Memory();
const pool = new Jobs<BakeOptions, Baked>({
  url: new URL("./bake-worker.js", import.meta.url),
  memory,
  workers: 2,
  maxQueue: 8,
});

function room(y: number): BakeOptions {
  const receiver = { origin: [0, 0, 0], u: [4, 0, 0], v: [0, 0, 4], normal: [0, 1, 0] } as const;
  return {
    width: 144,
    height: 96,
    receiver,
    patches: [
      {
        ...receiver,
        origin: [0, y, 0],
        normal: [0, -1, 0],
        albedo: [0.7, 0.3, 0.2],
        irradiance: [6, 3, 1],
      },
    ],
  };
}

const rooms = [room(1), room(2)];
const ram = rooms.reduce((sum, item) => sum + item.width * item.height * 8, 0);
const maps = memory.reserve("Room pixels", { ram });
try {
  const results = await Promise.all(rooms.map((item) => pool.run(item, { bytes: 8192 })));
  for (const { id, value } of results) console.log(id, value.pixels[0]);
} finally {
  pool.dispose();
  maps.release();
}
```

在引擎内直接使用 `engine.resources`。可将结果交给 `uploadLightmap(device, value)`，另行登记纹理预算，销毁纹理并等 GPU 用完后再释放。上述例子按每像素 8 字节预留输出 RAM，另按每个房间 8192 字节估算临时空间。需要跨帧保存时，把预留保留到所有读取者结束，或交给[资产注册表](assets.md)管理。

运行 `pnpm test:browser` 可检查[双线程烘焙](../packages/runtime/jobs/test/bake-worker.ts)和[主线程校验](../packages/runtime/jobs/test/in-browser.ts)。测试让两个真实 Worker 在开工前相互确认，逐位对照同步烘焙结果并上传 WebGPU。同步确认只用于测试。宿主最终得到的并行度受硬件和浏览器调度影响。

## 队列、快照与回收

| 选项          | 行为                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------- |
| `url`         | 必填。同源 HTTP 或 HTTPS 模块的 `URL` 对象。宿主选择和审核脚本及其依赖，不接收来自关卡数据或 Agent 的脚本地址。   |
| `memory`      | 必填。共用 [Memory](resources.md) 的 RAM 预算。                                                                   |
| `workers`     | 默认 2，允许 1 到 16。优先复用现有空闲线程。每个线程同时处理一项任务。                                            |
| `maxQueue`    | 默认 32，仅计算等待中的任务。0 表示没有空闲执行名额时直接拒绝。                                                   |
| `timeoutMs`   | 默认 30000，排队和执行合计的时限。单次 `run` 可以覆盖。超时以 `TimeoutError` 拒绝，后台标签页的实际定时可能较迟。 |
| `workerBytes` | 默认每线程 8 MiB，估算 JS 运行环境、代码和可复用缓存。按工作负载调整，无法据此推断浏览器实际驻留量。              |
| `idleMs`      | 默认 30000。空闲超时会终止 Worker 并归还预算。`pool.trim()` 可立即回收所有空闲线程。                              |

`pool.run(input, { signal, transfer, bytes, timeoutMs })` 返回 `Promise<{ id, value }>`。输入可用结构化复制的基本值、普通对象、数组、`ArrayBuffer` 和类型化视图。任务间无需共享内存或跨源隔离。输入不接受 `SharedArrayBuffer`、函数、访问器或带自定义原型的对象。

- 在受理时创建快照。所有二进制视图按其完整的底层缓冲区计费，多份视图共用的缓冲区只计一次。`bytes` 是额外预估的工作空间、普通 JS 数据及尚未单独计费的输出字节数。任务结束时释放在途预留。任务池无法限制受信任脚本内部的实际分配。
- 默认复制输入。想移交一块大数组时，使用 `pool.run(data, { transfer: [data.buffer] })`。传入的每个 `ArrayBuffer` 必须出现在输入中且只列一次。受理后原缓冲区立即[脱离调用方](https://developer.mozilla.org/zh-CN/docs/Web/API/Web_Workers_API/Transferable_objects)，包括仍在排队的任务。同一缓冲区的所有视图一起失效。只想交出部分数据时先用 `.slice()` 取得独立副本。
- 队列已满、受理前取消、预算检查失败时不会取走缓冲区。受理后的中止、超时或脚本启动失败不会把已移交的输入还给调用方。需要重试时保留原始资产。普通数据经一次复制后，任务池将自有缓冲区直接移交 Worker。
- 取消可传 `AbortSignal` 或按任务 ID 调用 `pool.cancel(id)`。排队中的任务仅移出队列。正在执行的任务会[直接终止对应线程](https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate)，不保证运行 Worker 内的清理函数。执行失败会淘汰该线程，后续任务自动使用新的工作线程。宿主负责处理拒绝，不会隐式重试失败项。
- `pool.dispose()` 拒绝未完成任务并终止全部线程。通过 `engine.use(pool)` 或 `game.use(pool)` 安装时，插件卸载会自动调用它。直接作为工具使用时请在 `finally` 中清理。

## ECS 和 Agent

Worker 不接收世界、组件存储、渲染器或求解器。对影响玩法的运算，在异步系统里先收集同一步的输入，等待 `Promise.all` 后再按提交顺序写回世界。不要在各自的完成回调中抢先写状态。回放重建相同初始输入，按稳定的实体 ID 或请求顺序归并。任务编号只在当前池内有效。[回放测试](../packages/runtime/jobs/test/jobs.test.ts)让两次计算以相反顺序完成并检查最终组件值。仅供呈现的后台烘焙可放在资产加载器里，离开分区时传递已有的取消信号。

```ts
import { jobOperations } from "@crystal/jobs/agent";

engine.use(pool);
engine.use({
  name: "job-tools",
  requires: ["jobs"],
  systems: [],
  operations: jobOperations(pool, { cancel: true }),
});
```

`jobs.stats` 需要 `read` 权限，返回当前线程、排队与执行数量、估算字节和累计完成、失败、取消、超时数。`jobs.list` 需要 `debug` 权限，按提交 ID 分页，接受 `{ after, limit }`。用上一页末项的 `id` 继续，每页最多 128 项。仅返回 ID、状态与任务预留字节。仅当宿主显式开启 `cancel` 时才注册需要 `write` 的 `jobs.cancel`。建议只对允许中断的后台任务池启用。操作目录不提供执行任意任务或更换脚本的入口。
