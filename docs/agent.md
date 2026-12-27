# 使用 @crystal/agent 操作运行中的场景

宿主持有 `Catalog`。开发者控制台、浏览器自动化和本地 MCP 客户端可以用相同的操作描述和处理函数。只有宿主能安装、卸载模块和读取完整诊断。连接默认没有权限。写代码时可以按名称检索模块、成员和类型签名，参见[离线 API 发现与运行时操作覆盖](agent-coverage.md)。

## 在浏览器或 Node 中注册操作

```ts
import { Catalog, operation, schema as s } from "@crystal/agent";

const catalog = new Catalog();
const camera = { zoom: 1 };
const unload = catalog.install([
  operation({
    id: "camera.setZoom",
    summary: "设置相机缩放倍率",
    permission: "write",
    input: s.object({ zoom: s.number({ minimum: 0.25, maximum: 4 }) }),
    run: ({ zoom }) => {
      camera.zoom = zoom;
      return { zoom };
    },
  }),
]);

const agent = catalog.connect(["write"]);
const page = agent.search({ query: "相机" });
const detail = agent.describe("camera.setZoom");
if (page.ok && detail.ok) {
  const result = await agent.invoke(detail.value.id, { zoom: 2 }, detail.value.revision);
  if (!result.ok) console.error(result.error.code, result.error.path);
}
unload();
```

- `install` 将一组操作一次性发布。ID 用英文字母开头，后续允许英文字母、数字和 `._:/-`，总长至多 128。摘要至多 512 个 UTF-16 码元。重名、无效描述或不支持的参数结构会在发布前抛错。卸载函数可重复调用，已开始的处理器仍会执行完毕。
- `connect` 拷贝权限列表。按需分别授予 `read`、`write`、`debug`、`external`，各项独立。只把连接交给调用者。未授权操作与未注册操作统一返回 `NOT_FOUND`。本包信任宿主安装的代码，无法隔离同一进程内的第三方脚本。宿主负责身份、场景和对象授权、敏感操作确认、限流以及结果脱敏。
- 需要多种授权的操作保留主要的 `permission` 并声明 `requires`。例如 `permission: "write", requires: ["debug"]` 表示两者都要有。搜索、描述和执行都采用同一个判断，包括本地目录、开发连接和权限受限的页面桥。附加权限不能重复，安装后修改原数组不会改变目录。
- `search({ query, limit, cursor })` 对 ID 和摘要进行不区分大小写的子串匹配，按 ID 排序。无参数即可遍历，默认每页 10 项，上限 50。后续请求重复查询，将 `value.nextCursor` 原样传入 `cursor`。遇到 `STALE_CURSOR` 从首页重查。
- `describe(id)` 返回摘要、权限、输入结构和目录版本。建议传入该版本执行 `invoke(id, args, revision)`，避免热替换后调用同名处理器。遇到 `STALE_REVISION` 先重新查看契约。目录版本只反映模块注册变化，场景的并发编辑条件由操作自身校验。

引擎会先校验操作与插件依赖，再一起安装。失败和没有公开操作的模块不会让已有的版本号或分页游标失效。独立宿主可用 `catalog.install(entries, beforePublish)` 在操作校验后、目录发布前执行同步安装。回调抛错即取消本次发布。回调中不要再次修改操作目录。

热替换玩法模块时请复用原有的组件定义。名字相同的两个 `component()` 调用产生不同的组件标识，重建实体不会移除已注册的组件表。更换不兼容的组件结构时请创建新世界。

## 选择可查看的组件和可提交的输入

在引擎模块的 `operations` 中注册 `inspectComponent` 和 `inputCommand`。前者由游戏作者指定组件和公开字段，后者将已校验的参数转成游戏输入。二者也可以从 `@crystal/agent` 导入，配合独立的 `World`、`Game` 和 `Catalog` 使用。

```ts
import {
  component,
  createEngine,
  inputCommand,
  inspectComponent,
  schema as s,
} from "@crystal/engine";

type Input = { type: "award"; points: number };
const engine = await createEngine<Input>(canvas);
const score = component<{ points: number; privateNote: string }>("score");
const player = engine.world.create();
engine.world.set(player, score, { points: 0, privateNote: "local" });
engine.use({
  name: "match",
  systems: [
    {
      phase: "update",
      run({ world, inputs }) {
        for (const input of inputs) world.singleton(score).points += input.points;
      },
    },
  ],
  operations: [
    inspectComponent(engine.world, score, {
      id: "match.score",
      summary: "读取选手分数",
      project: ({ points }) => ({ points }),
    }),
    inputCommand(engine, {
      id: "match.award",
      summary: "下一模拟步为选手加分",
      input: s.object({ points: s.integer({ minimum: 1, maximum: 10 }) }),
      command: ({ points }) => ({ type: "award", points }),
    }),
  ],
});

const agent = engine.connect(["read", "write"]);
await agent.invoke("match.award", { points: 4 });
await agent.invoke("game.step");
const result = await agent.invoke("match.score", { entities: [player] });
await engine.unuse("match");
```

- `inspectComponent` 需要 `read`。先用 `world.entities` 查看实体 ID 和组件名，再在 `entities` 指定 1 至 64 个正整数。按请求顺序返回 `{ id, value }`，实体或组件不存在时返回 `{ id, missing: true }`。查询按 ID 直接访问，未注册的组件没有读取内容的操作。
- `project(value, entity)` 由可信宿主提供，应同步返回所需的 JSON 数据，避免修改组件或返回整个对象。客户端不能传入代码、属性路径或字段选择器。需要按玩家隔离数据时，由宿主限制连接或实现专用的授权操作。
- `inputCommand` 需要 `write`。参数先通过操作目录的严格校验，`command(args)` 再构造一条输入交给 `send`。`{ queued: true }` 表示已排队。系统在后续模拟步按输入顺序处理，录制时与玩家输入一同进入回放。实体存活、物品归属等玩法条件仍由系统在消费时检查。
- 卸载模块后两个操作立即从目录移除。已经排队的输入遵循原有的游戏规则。组件仍由世界和玩法模块管理。调试性能时还可通过独立的 `debug` 权限查看[帧与模拟步耗时](engine.md#按帧检查性能)。

## 参数与错误

构造器生成可序列化的 [JSON Schema 2020-12 子集](https://json-schema.org/draft/2020-12/json-schema-validation)。输入根节点必须是 `s.object({...})`。对象默认所有字段必填，未知字段会被拒绝。用 `s.optional(field)` 表示可省略属性。

| 构造器                                  | 允许的数据                                   |
| --------------------------------------- | -------------------------------------------- |
| `s.number({ minimum, maximum })`        | 有限数值，含上下界                           |
| `s.integer({ minimum, maximum })`       | JavaScript 安全整数                          |
| `s.boolean()`                           | 布尔值                                       |
| `s.string({ minLength, maxLength })`    | 按 Unicode 码点计数的字符串                  |
| `s.enum(["low", "high"])`               | 有限个不同的字符串选项                       |
| `s.array(item, { minItems, maxItems })` | 逐项校验的数组，可嵌套对象或数组             |
| `s.anyOf([variantA, variantB])`         | 至少符合一种完整的参数结构，每种结构独立检查 |

各项边界均可省略。处理器可同步或异步执行，参数会复制，返回值应为 JSON 数据，无返回值按 `null` 处理。避免把 GPU 句柄、循环引用或含敏感数据的对象放入结果。

目录调用返回 `{ ok: true, value }` 或 `{ ok: false, error: { code, message, path? } }`。`INVALID_ARGUMENT` 的路径采用 [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901.html)，例如 `/args/points/0/x`。处理器异常返回 `EXECUTION_FAILED`，无法序列化时返回 `INVALID_RESULT`。两者都可能已经产生副作用，重试前先检查场景。本包不提供回滚或自动重试。

`catalog.history()` 返回按完成顺序排列的 `{ sequence, id, code }` 调用记录副本，不包含原始参数、返回值或异常堆栈。`new Catalog(128)` 的默认容量为 128，可配置 0 至 4096，设为 0 关闭。模拟步、回放与 GPU 诊断由宿主模块另行提供。

## 接入 MCP

调试自己已打开的浏览器游戏时，使用[开发页与本机 MCP 进程配对](agent-dev.md)。它复用现有引擎和操作目录，默认只读。下方的 `serveStdio` 用于处理器与 MCP 服务位于同一 Node 进程的项目。

```ts
import { serveStdio } from "@crystal/agent/stdio";

// 在宿主进程内完成注册后启动，标准输出留给协议消息。
await serveStdio(catalog.connect(["read"]));
```

Node 专用子入口实现 [MCP 2025-11-25 的 stdio 传输](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)。每行一个 JSON-RPC 消息，按接收顺序处理。客户端发送 `initialize` 并在收到回复后通知 `notifications/initialized`。支持 `ping`、`tools/list` 与 `tools/call`。浏览器可以直接用 `agent`，或为每个可信连接创建 `createMcpHandler(agent)` 接收已解析的消息并等待回复。通知没有回复。

| 固定工具           | 调用参数                        |
| ------------------ | ------------------------------- |
| `crystal.search`   | 可选 `query`、`limit`、`cursor` |
| `crystal.describe` | `id`                            |
| `crystal.invoke`   | `id`，可选 `args` 和 `revision` |

工具返回结构化内容及兼容文本。无效 JSON、未知工具等产生协议错误。有效工具内的操作失败设置 `isError`，具体错误在 `structuredContent.error`。参见 [MCP 工具约定](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)。

在工作区执行 `node --conditions=crystal --test packages/runtime/agent/test/*.test.ts` 可检验权限、热卸载、输入校验、千项扩展下的固定工具列表及真实子进程通信。

## 从 stdio 连接一个运行中的示例

在仓库根目录执行 `pnpm install`，并确保 Playwright 能找到支持 WebGPU 的 Chromium。需要指定浏览器可执行文件时设置 `CHROMIUM_PATH`。MCP 客户端可启动以下命令。

```sh
node --conditions=crystal scripts/agent.mjs tidelight
```

进程只构建所选示例，在临时回环端口提供本地页面，并使用独立浏览器配置目录。页面通过 `?paused` 停在第一帧。它通过页面的 `window.crystal` 连接真实场景。标准输入和输出只传 MCP 消息，日志写入标准错误。关闭标准输入后，进程会处理已收到的消息，关闭浏览器和本地服务，删除临时文件。

| 启动参数                     | 可用能力                                 |
| ---------------------------- | ---------------------------------------- |
| 只指定目录名，如 `tidelight` | 读取场景状态、实体和资源摘要             |
| 添加 `--debug`               | 额外获取 GPU 诊断、PNG 预览和调试记录    |
| 千灯山添加 `--taa`           | 启用时域抗锯齿，权限按其他参数单独授予   |
| 千灯山添加 `--tsr`           | 启用时域超分辨率，和 `--taa` 互斥        |
| 添加 `--debug --gpu-timing`  | 允许示例在创建设备时申请 GPU 时间戳      |
| 添加 `--write`               | 额外提交玩法输入、单步、暂停和恢复       |
| 同时添加 `--debug --write`   | 在同一场景中执行操作，再查看变化后的图像 |

权限取启动选项和页面连接的交集。命令行不开放 `external`。桥接层在调用前核对权限，使用刚读取的目录版本执行，模块替换会使旧调用失效。场景名必须对应仓库中已有的示例目录。浏览器的网络请求限于所选示例的本地资源，WebSocket 连接被阻止。只运行可信的仓库代码，命令行的权限开关无法约束示例本身的行为。

### 查询 GPU 时间戳

千灯山可单独使用 `--taa`，也可叠加在下列命令后。启用后搜索 `garden.taa`，能按当前权限发现 `stats`（读）、`sample`（调试）和 `reset`（写）。[时域对照图与测量条件](taa.md)记录了抖动与页面更新的关系。

选择 `--tsr` 时对应操作前缀为 `garden.tsr`。两种模式和默认 MSAA 都可以通过 `garden.graph.stats` 查看通道、分辨率选择与修订号，通过 `garden.graph.preview` 预览依赖，再按修订号调用 `garden.graph.select`。可搜索 `volumes` 检查体积，使用 `garden.fog`、`garden.exposure` 读取体积格点和测光数据。[画面调试实例](../examples/momiji/README.md#实时调整画面)包含完整的操作顺序。

运行 `node --conditions=crystal scripts/agent.mjs momiji --debug --gpu-timing`。该选项要求 `--debug`，不会授予玩法写权限。浏览器直接打开示例时可使用 `?paused&gpuTiming`。两种方式都要通过 `trace.configure` 再开启采样。

按顺序将以下参数传给 `crystal.invoke`。

1. `{"id":"trace.configure","args":{"enabled":true,"gpu":true}}` 开始采样。适配器不支持时返回 `gpu: "unsupported"`，可继续读取 CPU 数据。
2. `{"id":"gpu.sample","args":{"x":0,"y":0}}` 触发一次重绘，模拟步保持不变。
3. `{"id":"trace.frames","args":{"limit":1}}` 取出最近一项的 `sequence`。将它填入下一步。
4. `{"id":"trace.frame","args":{"sequence":1}}` 读取 `summary.gpu` 与 `gpuPasses`。若状态为 `pending`，稍后重查同一序号。详见[测量范围与回退](engine.md#按需测量-gpu-耗时)。
5. `{"id":"trace.configure","args":{"enabled":false}}` 关闭采样并释放历史。

[日冕荒原的操作表](../examples/heliograph/README.md#让智能体操作)展示如何从航图发现目标、提交驾驶输入、读取锁定状态并检查 GPU 页驻留与界面。

### 单步查看《潮光》

使用 `--write --debug` 启动服务。在完成 MCP 初始化后，按顺序调用三个常驻工具。下表给出每次调用的 `arguments`。

| 工具               | 参数                                                           | 观察结果                        |
| ------------------ | -------------------------------------------------------------- | ------------------------------- |
| `crystal.search`   | `{"query":"tide."}`                                            | 当前可用的海域操作              |
| `crystal.describe` | `{"id":"tide.aim"}`                                            | 坐标范围、权限和目录版本        |
| `crystal.invoke`   | `{"id":"tide.aim","args":{"x":355,"y":140}}`                   | 输入已入队                      |
| `crystal.invoke`   | `{"id":"game.step","args":{"count":80}}`                       | 已推进 80 个模拟步              |
| `crystal.invoke`   | `{"id":"tide.status"}`                                         | 已收集 1 枚星贝                 |
| `crystal.invoke`   | `{"id":"gpu.preview","args":{"maxWidth":480,"maxHeight":320}}` | 返回 PNG 图像，时钟仍在第 80 步 |

`createMcpHandler` 和 `serveStdio` 也接受异步的 `McpAgent` 实现。PNG 结果使用 [MCP 图像内容块](https://modelcontextprotocol.io/specification/2025-11-25/server/tools#image-content)。图片数据只出现在 `content` 内 `type: "image"` 的块中。文本块和 `structuredContent` 都保留尺寸、类型和 MIME 信息，避免重复传输 Base64。

从仓库根目录运行 `node --conditions=crystal --test scripts/agent.browser.mjs` 可验证真实子进程、独立权限、PNG 尺寸、模拟步和退出清理。

### 检查一次真实的运动

连续调用 `game.step` 和 `gpu.preview` 会绘制两次。同一时刻重绘时，物体在前后两帧可能已没有位移。如果要比较运动矢量、抖动或时域历史，给同一连接授予 `write` 和 `debug`，调用 `crystal.invoke` 并传入以下内容。

```json
{ "id": "game.stepPreview", "args": { "count": 1, "maxWidth": 960, "maxHeight": 540 } }
```

引擎暂停实时循环，推进输入的固定步数，再从这一次绘制中返回 PNG、模拟步 `tick` 和呈现帧号 `frame`。步数范围为 1 至 600，默认一步。宽高上限各 1 至 1,024，默认均为 640，保持纵横比且不放大。可以从代码调用 `await engine.stepPreview(1, 960, 540)`。采集预算在推进前预留。如果模拟已经执行，后面的绘制或编码失败不会回滚世界。失败后先通过 `game.status` 核对进度。

## 让智能体录制和重放

默认关闭录制。只有场景主动安装 `replayOperations` 才会发布录像操作，三项都需要 `write` 权限。将可公开的游戏输入列成严格的白名单。录像会包含玩家和智能体提交的这些输入，请勿将私密文本、账号信息或内部管理指令放入白名单。

```ts
import { createEngine, replayOperations, schema as s } from "@crystal/engine";

type Action = { type: "move"; dx: number } | { type: "jump" };
const engine = await createEngine<Action>(canvas, { seed: 7 });
engine.use({
  name: "training",
  systems: [],
  operations: replayOperations(engine, {
    scene: "training/v1",
    input: s.anyOf([
      s.object({ type: s.enum(["move"]), dx: s.number({ minimum: -1, maximum: 1 }) }),
      s.object({ type: s.enum(["jump"]) }),
    ]),
  }),
});
```

1. 在全新且暂停的场景里调用 `replay.start`，此时应为第 0 步且没有排队输入。它会返回场景标识和录制上限。录制期间不能增删模块。
2. 正常发送游戏输入、调用 `game.step`。也可启动帧循环，结束时先调用 `game.pause`。
3. 调用 `replay.finish` 解除录制，保存结果中的 `value`。只记录已经完成的步，最后一次排队但尚未消费的输入不在录像内。
4. 在相同初始内容和配置的**新实例**上调用 `replay.play`，参数为 `{ tape: value }`。验证整个录像后执行，完成时呈现最后一帧并保持暂停。通过场景状态操作对比结果。若要定位耗时，可在回放前开启[帧诊断](engine.md#按帧检查性能)。

录像默认最多 3,600 步。宿主注册 `replayOperations` 时可在 `scene` 和 `input` 旁设置整数 `maxTicks`，范围为 1 到 36,000。录制、快速重放与装载共用此上限。60 Hz 的场景设置 `maxTicks: 36000` 后可录制十分钟。每份录像仍限制在 1024 条输入、128 KiB 内。`game.step` 每次最多推进 600 步。

每份录像最多 1,024 条输入、128 KiB 紧凑 UTF-8 JSON。最多 128 个插件，每个名字最多 128 个码点。录制时给元数据预留空间。超限、某步含未批准输入或校验失败时，`truncated: true` 表示只留下之前可重放的完整前缀。游戏仍会继续运行。

`replay.play` 只接受当前场景契约允许的值，逐条校验输入，并检查场景标识、种子、模拟频率、插件顺序和步序。场景标识由宿主维护，变更初始内容或规则时请更新版本。录像可以编辑，无法证明来源。不要据此认定成绩可信。它不加载插件代码、写入组件快照或恢复外部资源。跨硬件物理结果及异步加载时序仍受[回放限制](gameplay.md#回放)约束。

### 实时观看与逐步检查

在新的暂停页面里给 `replay.play` 传 `{ tape, mode: "load" }`。两种模式使用相同的场景白名单和上限。装载模式先绘制第 0 步，之后沿用引擎时钟，无需客户端另设计时器。

| 调用                                      | 可以观察到的结果                                                   |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `replay.play` 传 `{ tape, mode: "load" }` | 有内容时 `tick === 0`、`paused === true`、`replay.active === true` |
| `game.step` 传 `{ count: 1 }`             | 停在接下来的一步并呈现画面。请求超过剩余步数时停在终点             |
| `game.resume`                             | 按 `hz` 实时播放，`paused === false`                               |
| `game.pause`                              | 等待执行中的物理任务和这一帧完成，返回暂停后的状态                 |
| `game.status`                             | 读当前 `tick`、`paused` 和 `replay.endTick`，不读取整份输入        |

到达终点自动停表，`tick === replay.endTick`、`paused === true`、`replay.active === false`。空录像装载后直接处于终点。播放期间包括中途暂停时不能更换插件、再装载或另开录制。现场输入不排队，使用 `engine.send` 和 `inputCommand` 的操作会返回 `{ queued: false }`。终点之后恢复接收输入，显式推进新的一步后状态不再含 `replay`。要重播，使用相同初始配置的全新实例。

宿主的可信代码可以直接调用 `await engine.loadReplay(tape)`，再用 `engine.start()`、`await engine.pause()`、`await engine.step(n)` 和 `engine.inspect()`。纯模拟层使用 `game.loadReplay(tape)`、`game.step(n)` 和 `game.advance(seconds)`。这两个直接装载方法和原有快速回放一样，只校验模拟配置与步序。对外部 JSON 应通过已注册的 `replay.play` 校验场景、输入和预算。中途退出使用 `await engine.dispose()` 释放资源。

### 在两个 MCP 会话间复现《潮光》

六个示例都已经注册录像操作。以 `node --conditions=crystal scripts/agent.mjs tidelight --write` 启动第一个会话，通过 `crystal.invoke` 顺序调用下表操作。

| 操作            | 参数 `args`         | 观察结果                                 |
| --------------- | ------------------- | ---------------------------------------- |
| `replay.start`  | `{}`                | 返回场景 `tidelight/v1` 与上限           |
| `tide.aim`      | `{"x":355,"y":140}` | 输入已排队                               |
| `game.step`     | `{"count":80}`      | 已完成 80 步                             |
| `replay.finish` | `{}`                | 保存 `structuredContent.value` 为 `tape` |
| `tide.status`   | `{}`                | 已收集一枚星贝                           |

以相同参数启动第二个进程。用 `crystal.invoke` 调用 `replay.play`，参数 `args` 为含有 `tape` 字段的对象。再次查询 `tide.status`，检查步内输入产生的相同进度。录像由客户端保管，桥接进程不自动写入文件。

`pnpm test:agent` 为六个示例分别在独立进程录制、快速回放和实时播放，检查输入白名单、拒绝无效录像后仍在第 0 步、现场输入屏蔽、两种模式的最终状态与退出清理。
