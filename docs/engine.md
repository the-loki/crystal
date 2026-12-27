# 引擎入口与生命周期

`@crystal/engine` 把一个 ECS 世界、一个 WebGPU 画布和一个操作目录放在同一条更新路径上。通过引擎安装的模块可以同时声明玩法系统、绘制函数、可发现的操作与释放函数。需要验证纯逻辑时，直接使用 `@crystal/core` 的同一个 `Game` 调度器。

```text
玩家输入 ────────┐
                ├─→ send → input → update → physics → late → 已完成的模拟步
Agent 公开操作 ──┘                             ↕                   ↓
                                          Jolt Worker       draw → WebGPU
                                                                 ↓
                                                   状态检查、像素采样、诊断
```

## 最小场景

```ts
import { createEngine, component, operation, schema as s } from "@crystal/engine";

const canvas = document.querySelector("canvas");
if (!canvas) throw Error("Missing canvas");
const engine = await createEngine<number>(canvas);
const tint = component<{ blue: number }>("tint");
engine.world.set(engine.world.create(), tint, { blue: 0.25 });

engine.use({
  name: "ocean",
  systems: [
    {
      phase: "update",
      run({ world, inputs }) {
        for (const value of inputs) world.singleton(tint).blue = value;
      },
    },
  ],
  draw({ encoder, view }) {
    const blue = engine.world.singleton(tint).blue;
    encoder
      .beginRenderPass({
        colorAttachments: [
          { view, clearValue: [0.02, 0.12, blue, 1], loadOp: "clear", storeOp: "store" },
        ],
      })
      .end();
  },
  operations: [
    operation({
      id: "ocean.tint",
      summary: "Set blue intensity on the next simulation tick",
      permission: "write",
      input: s.object({ blue: s.number({ minimum: 0, maximum: 1 }) }),
      run: ({ blue }) => engine.send(blue),
    }),
  ],
});

canvas.addEventListener("pointerdown", () => engine.send(0.6));
engine.resize(800, 450, devicePixelRatio);
engine.start();
const agent = engine.connect(["read", "write", "debug"]);
await agent.invoke("game.pause");
await agent.invoke("ocean.tint", { blue: 0.6 });
await agent.invoke("game.step", { count: 1 });
console.log(await agent.invoke("gpu.sample", { x: 10, y: 10 }));
engine.start();
```

实际应用应在卸载时解除事件监听并执行 `await engine.dispose()`。模块拥有其创建的网格、纹理、管线和其他外部资源，画布与设备由引擎持有。默认连接权限为空。仅向可信的调试宿主提供写入与调试权限。

## 一帧的约束

- 引擎启动时处于暂停状态，`start()` 跟随屏幕刷新。按 `hz` 累积更新次数，通过 `maxSteps` 限制追帧。异步系统完成前不会发布本次模拟步或启动下一帧。期间收到的新输入进入下一步。
- 模块的 `draw` 按安装顺序执行。绘制函数同步编码到同一帧的 `encoder` 和 `view`，只读玩法状态。第一个通道清屏，叠加层保留先前内容。引擎在所有模块完成后统一提交。
- `await engine.pause()` 等待在途工作结束。`await engine.step(n)` 暂停并精确推进 n 次，最后绘制一帧。`await engine.render()` 只重绘。`await engine.capture()` 重绘并异步返回当前 RGBA8 像素。捕获不更改游戏时间。
- `await engine.unuse(name)` 卸载模块，同时注销绘制和操作。依赖仍存在时拒绝卸载。销毁时按逆序清理。world、插件与资源的归属边界见[架构决定](adr/0002-ecs-gameplay.md)。
- 失败时自动帧循环停下，`game.status` 给出最近错误和已完成的序号。对已经修改过组件的失败系统没有事务回滚，应从已知场景重建。通过 `gpu.inspect` 查看设备丢失和最近验证错误。设备丢失后需重建画布资源。

引擎持有共享的[资源预算](resources.md)。模块在分配前登记成本，卸载时释放自己的预留或租约。引擎销毁时关闭缓存并等待已提交的 GPU 命令完成。

引擎和 `openGPU` 返回的表面使用同一套提交逻辑。绘制、结束编码或提交在同步阶段抛错时，本帧的反馈读回槽会退回池中，阴影页、运动向量与时域颜色历史失效。下一帧会重画所需的页。已提交的队列工作与预算仍按原来的生命周期完成。该机制不能撤回已经执行的 `queue.writeBuffer`、外部状态修改或异步报告的设备错误。

低层宿主也可从 `@crystal/gpu` 导入 `submitCommands(device, encoder => { ... })`，在回调里同步编码，由它结束并提交。需要撤销临时状态时，在回调内部调用 `onFrameAbort(encoder, cleanup)` 注册同步清理。裸编码器仍由调用方负责提交与中止清理。直接使用引擎的 `frame.encoder` 时不要再次提交。

在 `draw(frame)` 中通过 `frame.afterSubmit(callback)` 注册只对这次提交有效的回调。最后一个绘制模块完成编码并提交后，回调按注册顺序运行。可用它启动[页反馈读回](virtual-texture.md)。回调中抛出的第一个同步错误会在其余回调执行后重新抛出。已提交的帧不会触发中止清理。提交并不保证 GPU 已完成，释放在途资源仍需等待队列。

## 在新场景中复现输入

在暂停且没有排队输入的全新实例中安装好模块，调用 `const finish = engine.record()`，随后可按正常方式运行或单步。等待模拟结束后用 `const tape = finish()` 取得[有界的输入记录](gameplay.md#回放)。在相同初始世界、种子、频率和插件顺序的新实例上调用 `await engine.replay(tape)`，一次连续回放结束后绘制最终帧。实例保持暂停。尝试过模拟步的世界即使首步失败也不再是全新实例。

直接的开发者 API 只接收受信任的录像。它不会反序列化世界、重置现有实例或恢复外部资源。回放期间应暂停其他输入来源，并在重建时使用相同的场景内容与物理配置。

## 预览当前画面

`gpu.preview` 需要 `debug` 权限。它调用 `engine.preview(maxWidth, maxHeight)`，将 WebGPU 当前帧按比例缩小到独立的输出画布，随后编码 PNG。小于上限时保持原尺寸。`maxWidth` 和 `maxHeight` 均为可选整数，各自默认为 640，范围为 1 至 1024 像素。只需检查某个坐标时，使用 `engine.sample(x, y)` 或 `gpu.sample`，以左上角为原点，返回所在帧尺寸、坐标和该位置的 RGBA8 四个通道值。截帧、点采样和预览都遵守[内存预算](resources.md#画面诊断的临时开销)。

```ts
const preview = await engine.connect(["debug"]).invoke("gpu.preview", {
  maxWidth: 480,
  maxHeight: 320,
});
```

成功时，浏览器端的 `preview.value` 包含 `type`、`mimeType`、`width`、`height` 和 Base64 编码的 `data`。[MCP 桥接层](agent.md) 把图像交给客户端的原生图像块。预览不会主动推进模拟。要比较两个确切的模拟步，请先暂停帧循环。

## 按帧检查性能

诊断默认关闭。只有带 `debug` 权限的连接能发现或调用 `trace.*`。历史只留在当前引擎内存里，所有获授权的连接共用一份。下面的例子还使用 `write` 推进暂停的游戏。排查运行中的游戏时可以只开启采样、观察几帧，再查询。

```ts
import type { TraceFrame, TracePage } from "@crystal/engine";

const inspector = engine.connect(["debug", "write"]);
await inspector.invoke("trace.configure", { enabled: true, capacity: 30, every: 1 });
try {
  await inspector.invoke("game.step", { count: 3 });
  const page = await inspector.invoke("trace.frames", { limit: 1 });
  if (!page.ok) throw Error(page.error.message);
  const recent = (page.value as TracePage).items.at(-1);
  if (recent) {
    const row = await inspector.invoke("trace.frame", { sequence: recent.sequence });
    if (row.ok && row.value) {
      const frame = row.value as TraceFrame;
      console.table(frame.systems);
      console.table(frame.passes);
    }
  }
} finally {
  await inspector.invoke("trace.configure", { enabled: false });
}
```

- `trace.configure` 必填 `enabled`。开启后采下一帧，随后每 `every` 帧采一次，间隔为 1 至 600，默认 1。环形缓存保存最近 `capacity` 个样本，容量为 1 至 120，默认 60。关闭、重新配置和销毁引擎都会释放历史。未采样的帧不做逐系统、逐通道计时或分配计时记录。
- `trace.frames` 返回设置、当前数量 `count`、最早可用序号 `oldest` 和按序排列的摘要 `items`。默认取最近 8 条，可指定 `limit` 为 1 至 32。给定 `after` 时从该序号之后按序号递增读取。首次可传 0，若 `more` 为真，传入本页最后一条的 `sequence` 继续。若下一条序号比 `oldest` 小，说明已有样本被覆盖。
- `trace.frame` 以 `sequence` 查询明细，序号过期或不存在时返回 `null`。序号在引擎生命周期中单调增加，重新配置也不会复用。系统、绘制与渲染图记录每类最多保留 256 条，超出后保留前 255 条和最后一条，摘要 `truncated` 为真。名称最多 128 个 UTF-16 码元。总数和累计时间覆盖全部调用，记录不包含输入、事件载荷、组件数据或异常文本。

### 读懂一次采样

`source` 区分自动刷新 `clock`、手动推进 `step`、重绘 `render`、回放 `replay` 和像素捕获 `capture`。一次推进对应一次绘制。摘要 `startTick` 和 `tick` 是前后已完成的模拟步序号，`frame` 对应绘制回调中的帧号，未进入绘制便失败时为 `null`。失败系统仍报告尝试执行的步号，并带有 `failed` 标记。

| 字段                        | 含义                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `wallMs`                    | 从本次工作开始到完成或失败的经过时间，单位毫秒。包括异步等待。捕获画面时也包括像素读回                                  |
| `systemWallMs` 与 `systems` | 摘要给出累计时间和调用数。明细按执行顺序列出插件、阶段、插件内系统下标、步号、经过时间、是否等待 Promise 和发出的事件数 |
| `cpuEncodeMs` 与 `draws`    | 主线程调用各模块同步绘制函数的累计耗时及调用数。明细给出每个模块的耗时                                                  |
| `passes`                    | 实际执行的渲染图通道数。明细的 CPU 编码耗时已包含在所属绘制模块内。直接编码的模块只计入 `draws`                         |
| `ram` 与 `vram`             | 此次采样结束时的登记字节数 `used` 和[资源预算](resources.md)自创建以来的峰值 `peak`。显存按登记成本估算                 |

在同一帧的一个绘制插件内，渲染图通道按开始顺序分配 `id`，按结束顺序写入明细。`parent` 为上层通道 ID，0 代表顶层。可以按 `plugin`、`parent` 区分水面倒影和主场景各自的同名通道。`cpuEncodeMs` 包含子通道，`cpuSelfMs` 扣除了直接子通道的时长。统计多层合计时请将自身耗时相加，避免重复计算。

上述 CPU 计时无法推断 GPU 执行时间或 Worker 的纯计算时间。物理系统的 `wallMs` 包含线程通信、任务排队和等待结果的时间。采样本身也有开销，短通道可能因浏览器时钟精度而显示为零。

独立使用 `Game` 时可向 `step(times, observe)` 或 `advance(seconds, observe)` 传入同步回调，逐条接收 `SystemTiming`。`@crystal/graph` 的 `tracePasses(observe, encode)` 只观察同步执行 `encode()` 期间运行的图。嵌套调用优先通知最内层，返回或抛错即恢复原观察者。观察者应避免抛错或修改玩法状态。

### 按需测量 GPU 耗时

设备创建与采样分开控制。默认不请求 `timestamp-query`。给 `createEngine` 或 `openGPU` 传入 `{ gpuTiming: true }` 后，适配器支持时才会申请该特性。仅持有 `debug` 权限的连接也可以配置采样并读取数据。

```ts
import { createEngine, type TraceFrame, type TracePage } from "@crystal/engine";

const engine = await createEngine(canvas, { gpuTiming: true });
const agent = engine.connect(["debug"]);
await agent.invoke("trace.configure", { enabled: true, gpu: true, every: 4 });
try {
  await engine.render();
  const page = await agent.invoke("trace.frames", { limit: 1 });
  if (!page.ok) throw Error(page.error.message);
  const item = (page.value as TracePage).items.at(-1);
  if (item) {
    const { sequence } = item;
    const read = () => agent.invoke("trace.frame", { sequence });
    let reply = await read();
    for (let i = 0; i < 10 && reply.ok && reply.value; i++) {
      if ((reply.value as TraceFrame).summary.gpu.status !== "pending") break;
      await new Promise((resolve) => setTimeout(resolve, 16));
      reply = await read();
    }
    if (reply.ok && reply.value) {
      const { summary, gpuPasses } = reply.value as TraceFrame;
      console.log(summary.gpu.status, summary.gpu.ms);
      console.table(gpuPasses);
    }
  }
} finally {
  await agent.invoke("trace.configure", { enabled: false });
}
```

- `trace.configure` 和 `trace.frames` 返回的 `gpu` 为 `disabled`、`not-requested`、`unsupported`、`available` 或 `lost`。这些状态依次表示未开启 GPU 采样、创建设备时未请求、适配器不支持、可以测量或设备已丢失。未请求特性或适配器不支持时可继续采集 CPU 计时。未请求特性或已丢失设备时需重建设备才能测量 GPU。设备丢失会释放查询资源，已有采样仍可查阅。
- 摘要中的 `gpu.status` 会标明未采样原因，或显示 `pending`、`ready`、`busy`、`budget`、`no-frame`、`invalid`、`failed`。遇到 `pending` 时稍后以**相同序号**重查明细。槽位繁忙或预算不足时只跳过本次测量。模拟失败且尚未绘制时为 `no-frame`。异常计数差为 `invalid`。创建、提交前绘制或读回失败时为 `failed`。
- `gpu.ms` 随 `ready` 返回。单位为毫秒，覆盖同一帧编码器上首尾两个空计算通道之间的所有绘制命令，包括未单独标记的通道。提交前的 CPU 工作、队列中更早的任务、结果读回和浏览器呈现均在测量区间外。时间戳与标记本身有成本。短通道可能显示为零。[WebGPU 规范](https://www.w3.org/TR/webgpu/#timestamp)允许计数器重置，负差或超出安全整数范围的纳秒差会产生 `null`。
- 明细 `gpuPasses` 按编码顺序列出 `kind`、`name`、`plugin`、`parent` 和 `ms`。用同一插件的 `passes[].id` 匹配 `parent`，0 代表通道在图之外。内置标记涵盖精灵、粒子、Forward+ 灯光剔除、前向绘制、时域抗锯齿的累积与写回、Bloom 和合成。每帧最多保留 64 个已标记的实际 GPU 通道，`gpu.passes` 给出记录数，超额计入 `gpu.skipped` 并使 `truncated` 为真。部分通道没有标记，通道时间相加不代表整帧时间。
- `trace.configure` 的 `gpuSlots` 限制尚未返回的 GPU 测量数量，可设 1 至 32，省略时为 3。它与历史条数 `capacity` 相互独立。`trace.configure` 和 `trace.frames` 返回当前生效的上限，未启用或不支持时为 0。读回槽按需分配。全部占用时这一帧为 `busy`，后续轮询无法补回，`pending` 则可以稍后重读。
- 每槽为 130 个查询结果、解析缓冲和读回缓冲登记约 3,120 字节显存及 1,040 字节映射内存，驱动额外开销未知。帧提交后异步映射，绘制循环不会等待。改变上限、关闭采样、设备丢失或销毁引擎时释放原有的槽，有在途工作的槽位等队列完成后退还预算。

自定义通道可从 `@crystal/graph` 或 `@crystal/engine` 导入 `timedPass`。传入当前帧的编码器和描述符。辅助函数保留已有的 `timestampWrites`。每次调用 `beginRenderPass` 或 `beginComputePass` 前重新构造本次提交的计时描述符，不跨通道或帧缓存返回值。

```ts
const pass = encoder.beginRenderPass(
  timedPass(encoder, {
    label: "Water",
    colorAttachments: [{ view, loadOp: "load", storeOp: "store" }],
  }),
);
pass.end();
```
