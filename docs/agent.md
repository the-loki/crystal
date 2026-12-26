# 使用 @crystal/agent 操作运行中的场景

宿主持有 `Catalog`。开发者控制台、浏览器自动化和本地 MCP 客户端可以用相同的操作描述和处理函数。只有宿主能安装、卸载模块和读取完整诊断。连接默认没有权限。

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
- `search({ query, limit, cursor })` 对 ID 和摘要进行不区分大小写的子串匹配，按 ID 排序。无参数即可遍历，默认每页 10 项，上限 50。后续请求重复查询，将 `value.nextCursor` 原样传入 `cursor`。遇到 `STALE_CURSOR` 从首页重查。
- `describe(id)` 返回摘要、权限、输入结构和目录版本。建议传入该版本执行 `invoke(id, args, revision)`，避免热替换后调用同名处理器。遇到 `STALE_REVISION` 先重新查看契约。目录版本只反映模块注册变化，场景的并发编辑条件由操作自身校验。

## 参数与错误

构造器生成可序列化的 [JSON Schema 2020-12 子集](https://json-schema.org/draft/2020-12/json-schema-validation)。输入根节点必须是 `s.object({...})`。对象默认所有字段必填，未知字段会被拒绝。用 `s.optional(field)` 表示可省略属性。

| 构造器                                  | 允许的数据                       |
| --------------------------------------- | -------------------------------- |
| `s.number({ minimum, maximum })`        | 有限数值，含上下界               |
| `s.integer({ minimum, maximum })`       | JavaScript 安全整数              |
| `s.boolean()`                           | 布尔值                           |
| `s.string({ minLength, maxLength })`    | 按 Unicode 码点计数的字符串      |
| `s.enum(["low", "high"])`               | 有限个不同的字符串选项           |
| `s.array(item, { minItems, maxItems })` | 逐项校验的数组，可嵌套对象或数组 |

各项边界均可省略。处理器可同步或异步执行，参数会复制，返回值应为 JSON 数据，无返回值按 `null` 处理。避免把 GPU 句柄、循环引用或含敏感数据的对象放入结果。

目录调用返回 `{ ok: true, value }` 或 `{ ok: false, error: { code, message, path? } }`。`INVALID_ARGUMENT` 的路径采用 [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901.html)，例如 `/args/points/0/x`。处理器异常返回 `EXECUTION_FAILED`，无法序列化时返回 `INVALID_RESULT`。两者都可能已经产生副作用，重试前先检查场景。本包不提供回滚或自动重试。

`catalog.history()` 返回按完成顺序排列的 `{ sequence, id, code }` 调用记录副本，不包含原始参数、返回值或异常堆栈。`new Catalog(128)` 的默认容量为 128，可配置 0 至 4096，设为 0 关闭。模拟步、回放与 GPU 诊断由宿主模块另行提供。

## 接入 MCP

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

在工作区执行 `node --conditions=crystal --test packages/agent/test/*.test.ts` 可检验权限、热卸载、输入校验、千项扩展下的固定工具列表及真实子进程通信。
