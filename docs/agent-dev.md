# 在自己的本地游戏中连接 Agent

开发者可以把 MCP 客户端配对到**已经打开的游戏页面**。玩家输入、Agent 命令、画面和诊断共享同一个引擎实例。页面继续使用原有开发服务器、构建流程和游戏时钟。无需向 Crystal 仓库登记场景，无需公开 `window.crystal`，也不会启动新浏览器或启用浏览器调试端口。

仅在自己控制的本机开发环境启用。页面和 Node 两端都要接入。已有 `@crystal/engine` 的项目需要把同版本的 `@crystal/agent` 声明为直接开发依赖。仓库内可使用 `workspace:*`。独立项目可使用已构建的本地工作区包，详见[外部项目验证](#验证接入)。

## 1. 为 MCP 客户端建一个进程入口

在项目根目录创建 `game-agent.mjs`，把来源改成自己的游戏页面地址栏中 `location.origin` 的值。

```js
import { serveLive } from "@crystal/agent/dev/stdio";

await serveLive({ origin: "http://127.0.0.1:5173" });
```

在 MCP 客户端中配置一个 stdio 服务器。下面是常见的配置形式。将参数改成本机文件的绝对路径。客户端应启动这一个进程。

```json
{
  "mcpServers": {
    "crystal": {
      "command": "node",
      "args": ["/absolute/path/to/game-agent.mjs"]
    }
  }
}
```

已构建的包直接使用默认导出条件。从 Crystal 工作区的 TypeScript 源码运行时，在文件路径前添加 Node 参数 `--conditions=crystal`。标准输出只传 MCP 消息。服务在本机临时端口等待配对，默认把一次性配对码打印到本地标准错误。请使用本地私有日志查看，不要把配对码存入代码、URL 或聊天。如果客户端隐藏或转发标准错误，请向 `serveLive` 传入自己的 `onPairing(code)` 回调，在本机可信界面展示。

## 2. 在开发页面添加配对按钮

以下代码放在**仅开发环境使用的入口**。示例中的 `engine` 是正在运行的游戏引擎。生产入口只导入游戏本身。`@crystal/agent` 和 `@crystal/engine` 主入口均不包含配对连接。

```ts
import { connectLive } from "@crystal/agent/dev";
import type { Optional } from "@crystal/engine";

const button = document.createElement("button");
button.textContent = "连接本地 Agent";
document.body.append(button);
let disconnect: Optional<() => void>;
button.addEventListener("click", async () => {
  if (disconnect) return disconnect();
  const code = window.prompt("输入本地 MCP 进程显示的配对码");
  if (!code) return;
  button.disabled = true;
  try {
    const link = await connectLive(engine.connect(["read"]), code);
    disconnect = link.close;
    button.textContent = "断开 Agent";
    button.disabled = false;
    await link.closed;
  } catch {
    window.alert("未能连接，请检查本地来源与配对码。");
  } finally {
    disconnect = undefined;
    button.textContent = "连接本地 Agent";
    button.disabled = false;
  }
});
```

先打开游戏，再启动 MCP 服务。在 **120 秒**内点击页面按钮并粘贴完整配对码。每个进程只允许配对一个顶层页面。配对成功后使用独立的会话凭据。关闭按钮、页面离开、服务断开或请求超时都会结束会话。卸载开发模块时可主动调用 `link.close()`。之后如需重连，重启 MCP 服务获取新码。

## 3. 读取与调试同一场景

常驻工具始终为三个。可用下列调用确认连接。

| 工具               | 参数                                | 预期                                                         |
| ------------------ | ----------------------------------- | ------------------------------------------------------------ |
| `crystal.search`   | `{"query":"game.status","limit":1}` | 返回时钟操作                                                 |
| `crystal.describe` | `{"id":"game.status"}`              | 返回权限、输入结构和修订号                                   |
| `crystal.invoke`   | `{"id":"game.status","revision":2}` | 使用上一步实际返回的修订号，读取当前 `tick`、`paused` 等字段 |

默认服务端只读。权限是两端的交集。要查看画面，可在 `serveLive` 选项中显式加入 `grants: ["read", "debug"]`，页面对应使用 `engine.connect(["read", "debug"])`。重新配对后搜索 `gpu.preview`，按返回契约传入 `{"maxWidth":480,"maxHeight":270}`，结果中含原生 PNG 图片块。要暂停、单步、输入或恢复，双方还要显式加入 `"write"`。开发连接不转发 `external` 操作。

自定义系统通过原有的模块 `operations` 注册能力，可以只公开[选定的 ECS 字段和输入命令](agent.md#选择可查看的组件和可提交的输入)。安装或卸载模块后重新查询目录，三工具列表保持不变。默认不会序列化游戏世界或向客户端公开任意执行能力。

## 启动排障

| 现象                       | 检查方法                                                                                                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 能列出工具，调用提示先配对 | 确认配对码来自客户端启动的同一进程。独立启动第二个进程会生成另一组码。                                                                                                                                           |
| 配对被拒或连接失败         | 浏览器只允许本机 `localhost` 或 `127.0.0.1` 的顶层开发页。检查协议、主机和端口是否精确相同。来源不带尾随斜线、路径或查询串。检查配对码是否过期或用过。                                                           |
| 浏览器提示内容安全策略阻拦 | 本地开发页的 `connect-src` 需允许 `http://127.0.0.1` 上本次使用的临时端口。不要放宽生产页面的策略。                                                                                                              |
| 操作返回 `NOT_FOUND`       | 先查两端权限，再查是否安装了对应模块。未授权项目会从搜索和描述中隐藏。                                                                                                                                           |
| 报 `STALE_REVISION`        | 模块已发生变化，重新获取契约。变更中的分页应从首页开始。                                                                                                                                                         |
| 请求超时或回复过大         | 每条桥接请求上限 256 KiB，回复上限 8 MiB。可缩小图像尺寸或分页。默认单次转发超时 15 秒，服务端 `timeoutMs` 可在 100 至 120000 毫秒之间调整。处理器可能已经产生副作用。请先核对现场状态，连接不会自动重发写操作。 |

## 验证接入

当前仓库中的包是本地工作区包。运行 `pnpm build` 后，独立消费端可按[检验脚本](../scripts/consumer.mjs)的方式，将 `agent`、`engine`、`core`、`graph`、`gpu`、`resources` 的 `package.json` 和 `dist/` 放在临时项目的 `node_modules/@crystal/<包名>/` 下，再从项目加载两个开发子入口。

在 Crystal 仓库运行 `pnpm check` 检查配对生命周期、权限、导出和独立 TypeScript 消费端。运行 `pnpm test:agent` 会在临时项目中打开真实 WebGPU 游戏，验证手动输入、MCP 读取和写入、预览、超时、关闭后继续游玩。见[临时项目与真实子进程测试](../scripts/agent-dev.browser.mjs)。在 Node 进程内直接操作 `Catalog` 时可使用原有的 [stdio 接口](agent.md#接入-mcp)。
