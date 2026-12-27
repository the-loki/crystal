# Agent 能发现、调用和验证什么

写游戏时从包的公开导出找 API。连接运行中的游戏时，只查询宿主已授权的操作。两个入口均可按需取详情。生成网格、编写系统、组合渲染图等工作可直接在项目中调用 TypeScript API。运行中的场景通过同一套输入和 ECS 接收命令，不接受任意脚本、模块路径或整个世界的读写。

## 离线找代码入口

在已安装依赖的仓库中运行下列命令。无需构建、联网、启动浏览器或写索引文件。

```sh
node scripts/api.mjs
node scripts/api.mjs --from @crystal/geometry
node scripts/api.mjs --from @crystal/geometry --offset 8
node scripts/api.mjs World.singleton --from @crystal/engine
node scripts/api.mjs Renderer.
node scripts/api.mjs Operations
```

1. 不传参数时返回包和子入口、导出数量与源文件，每页最多 32 条。只有副作用的 Worker 入口可能没有命名导出，仍可定位启动文件。
2. `--from` 选择一个确切的导入路径。只传入口时列出顶层导出，包含类型。给出查询词时按名称搜索，忽略大小写，精确命中优先，再比较前缀和子串。可用 `类名.成员名` 缩小范围。
3. 结果每页最多 8 条。`next` 是下一页的 `--offset`。每条包含导入路径 `from`、名称、类别、签名摘要与定义位置。通过 `@crystal/engine` 查找 `World.singleton` 仍会指向定义它的 `core` 源码。导入点号前的符号，再通过实例或对象访问成员。

查询读取工作区各包的 `package.json` 中 `exports` 的 `crystal` 条件，由项目已有的 TypeScript 编译器解析别名、类型和再导出。查询覆盖公开导出和一层公开成员，过滤私有成员。签名优先显示类型名，例如 `gpuSkin` 的目标类型显示为 `SkinTarget`。用 `node scripts/api.mjs SkinTarget` 查找公开导入路径。签名只显示第一条重载，至多 240 个 UTF-16 码元。复杂类型、全部重载和使用约束请从返回的位置继续读源码、同包测试或文档。变更后再次查询，新导出自动可见。`pnpm check` 会逐个入口检查顶层导出的分页可达性。

## 连接一个场景

自定义项目可将[当前运行的开发页面与本机 MCP 进程配对](agent-dev.md)，直接使用相同的三个工具。以下命令为内置示例打开独立会话。

MCP 客户端可在仓库根目录启动 `node --conditions=crystal scripts/agent.mjs tidelight`。默认暂停且只读。常驻工具仅有以下三个。

1. 向 `crystal.search` 传 `{"query":"game.status","limit":1}`。使用关键词定位功能，浏览大目录时保留搜索词，将 `nextCursor` 传给下次的 `cursor`。
2. 向 `crystal.describe` 传 `{"id":"game.status"}`。查看权限、输入字段及取值范围，保存此次的 `revision`。
3. 向 `crystal.invoke` 传入 `id` 和刚取到的 `revision`。有输入时加 `args`。同一会话和权限下可重用契约。遇到 `STALE_REVISION` 时重查详情，游标过期时重新搜索。写入超时先核对状态，避免重复推进模拟。

已经持有浏览器连接的开发者可调用同名方法 `window.crystal.search`、`describe` 和 `invoke`。示例页本身是受信开发环境，命令行额外限制了可见权限。接入自己的宿主时按需授予 `read`、`write` 和 `debug`，参见[操作目录与回放](agent.md)及[帧诊断](engine.md#按帧检查性能)。

## 复算覆盖率与传输成本

需要支持 WebGPU 的 Chromium。可用 `CHROMIUM_PATH` 指定本地可执行文件。

```sh
node scripts/agent-coverage.mjs
pnpm test:agent
```

第一条直接输出 JSON 报告，第二条把同一验收和其他协议回归一起运行。每个默认场景、单独的 TAA 验收和 TSR 验收各启动四个临时 MCP 子进程，分别使用完整授权、只读、附加调试、附加写入。每个默认场景还有一个附加写入的独立进程验证实时播放。各默认场景的完整授权组额外传入 `--gpu-timing` 测量 GPU 时间戳，该选项不改变目录。每个进程使用独立的示例构建、浏览器与临时目录。结束时关闭标准输入并检查清理。报告只输出计数与字节数，不输出录制输入、整份契约或图片。

- 每页查 3 项，遍历所有授权结果并核对详情的名称、描述、权限、版本、严格对象结构。各场景同名操作共用契约，`replay.play` 的输入联合由各游戏分别限定。四种授权下的工具定义必须一致，裁剪后的操作列表逐项对照完整授权。
- 验收用例主动声明要读、写或调试的行为，使用详情中的版本调用。新增操作若未被用例实际使用，会列出遗漏并使检查失败。已有用例要求的操作若消失、权限改变或行为不符，同样会失败。脚本不会自动执行新发现的未知操作。
- 分别检查收集与冲刺、弹射、点灯与镜头控制、驾车、格挡、战斗和科考飞行。三款使用标准视图的游戏还会检查虚拟几何、调色、烘焙任务池及照明分区的卸载与重新加载。《日冕荒原》还检查 ECS 气候分区、指定点的沙尘强度、极光参数与体积查询。记录第 3 步生效的输入，推进至第 16 步，再在独立进程校验非法录像被拒、合法录像结束时的模拟步和场景状态相同。另查实体、内存、显存、像素、PNG、图形错误、帧与通道。GPU 时间戳不可用时会显示 `unsupported` 并核对 CPU 回退。
- 每个场景使用 [`game.stepPreview`](agent.md#检查一次真实的运动) 前进到第 18 步，实际取出该帧 PNG。用画布帧号检查是否多画了一次。报告中 `paired` 统计同时需要调试与写入的操作，它们在三组不完整授权中均被隐藏。
- 所有游戏都注册了[音效操作](audio.md)。用 `audio.status` 读取音效列表和混音分组，在锁定状态下测试音量、播放、移动声源、监听者和停止。即使拥有写权限，客户端也无法解锁本地扬声器。只有浏览器内的可信交互能开启声音。
- `playbackTicks` 是使用 [装载模式](agent.md#实时观看与逐步检查) 时自动暂停的模拟步序号。验证先插入一条应被忽略的现场输入，再手动推进到第 2 步并恢复时钟，核对最终步数及状态与快速重放一致。
- `discovered`、`described`、`exercised` 分别统计发现、读取契约、依预期调用成功的操作实例。同一 ID 在多个场景分别计数。每项 `denied` 代表一个场景、授权组合与隐藏 ID，要求直接描述和调用均返回 `NOT_FOUND`。

在六个默认示例上，Chromium 与 NVIDIA WebGPU 共验证 404 个操作实例，全部通过，并检查了 608 组隐藏操作。《千灯山》有 52 项，《宵祭》有 28 项，《潮光》有 32 项，《风切海岸》有 87 项，《雨幕遗庭》有 83 项，[《日冕荒原》](../examples/heliograph/README.md#让智能体操作)有 122 项。另测的 TAA 与 TSR 扩展分别通过了 3 项操作与 4 组隐藏检查。其他独立扩展与第三方宿主需另做验收。

`toolBytes` 统计 `tools/list` 中整个 `tools` 数组的紧凑 JSON，包含完整说明与参数结构，本次为 **1,008 字节**。测试将常驻清单控制在 2 KiB 内。`fullDetailsBytes` 是该场景全部详情组成的数组大小，本次为 10,342 至 53,369 字节，仅供对照。普通任务无需拉取全部详情。

`searchBytes`、`describeBytes` 和 `invokeBytes` 逐次统计查询 `game.status`、读取契约、带版本调用的请求和响应。每次都计入 JSON-RPC 外壳、文本与结构化结果，以及双向换行符。三次往返合为 `firstBytes`，本次为 1,900 至 2,204 字节。重用契约后一次往返的 `repeatBytes` 为 517 至 821 字节。另测的 `firstPageBytes` 是不带搜索词的默认首屏。这些指标均按 UTF-8 计，不含握手和工具列表，无法直接换算为模型 token 数。

## 扩展自己的场景

在宿主已有的 `engine` 和 `assets` 上，可以单独挂载资产诊断，让授权连接看到登记过的资源，写操作仅管理宿主显式选定的 ID。

```ts
import { assetOperations } from "@crystal/resources/assets/agent";

engine.use({
  name: "harbor-assets",
  systems: [],
  operations: assetOperations(assets, ["poster"]),
});
```

只需查询时省略白名单。卸载时调用 `await engine.unuse("harbor-assets")`。资源自身的生命周期仍由持有者管理。还可以按需挂载[世界分区](partition.md)的 `partitionOperations`、[并行任务](jobs.md)的 `jobOperations`、[时域抗锯齿](taa.md)的 `taaOperations`，或用[受限组件投影与输入命令](agent.md)公开游戏自己的状态和动作。运行 `node scripts/api.mjs Operations` 查找当前版本的接入函数。

使用 `node --conditions=crystal scripts/agent.mjs momiji --taa --debug --write` 启动《千灯山》，或在浏览器中打开 `momiji/?paused&taa=1`。搜索 `garden.taa.`，可发现历史状态、像素采样和历史重置。它们只在创建了该模块时出现。`--taa` 只改变启动配置，不额外授权。报告中的 `taa` 项单独统计这些可选操作，避免与默认场景重复计数。可选扩展的独立权限与卸载测试由 `pnpm check` 和 `pnpm test:browser` 执行，场景中的时域历史检查可用 `pnpm test:examples momiji` 复现。
