# 智能体如何按需发现、操作与调试全部能力

[研究问题](https://github.com/the-loki/crystal/issues/4) · [Crystal 的智能体优先 WebGPU 游戏引擎路线](https://github.com/the-loki/crystal/issues/1)

建议把**公开操作**定为最小单位。模块注册一次操作的参数、结果、副作用、权限和处理函数。开发者、调试器和智能体调用同一实现。智能体常驻三个入口，依次查目录、看单项契约、执行操作。计时、截图、单步、回放和第三方模块也走这条路径。以下为设计建议与验收方法，尚未在 Crystal 中验证。

## 一次操作怎样完成

[Bevy 的远程调试源码][bevy]把组件结构、诊断和世界检查做成可查询方法，[方法发现和运行时注册][bevy-discover]覆盖自定义处理器。[Anthropic 的工具检索实验][search]展示了按需加载定义的做法。Crystal 可以把检索放在引擎端，客户端只需支持普通工具调用。

| 常驻工具 | 输入 | 返回给智能体的内容 |
| --- | --- | --- |
| `crystal.search` | 可选的关键词、模块、游标 | 一页有权限查看的 ID、短说明、副作用、可用性、目录版本和可选的下一页游标。空查询能遍历全部。 |
| `crystal.describe` | 精确操作 ID | 该项的输入与输出结构、单位和边界、前置条件、权限、回放策略、示例及可能错误。 |
| `crystal.invoke` | 操作 ID、参数，必要时带目标、版本和去重键 | 结构化结果，附操作追踪号、实际生效的模拟步和状态版本，或可恢复错误。 |

例如，在有编辑权限的场景里搜索 `camera`，取得 `camera.setZoom`，查看详情后发现倍率范围为 0.25 至 4。以下仅展示拟议的引擎参数和错误体，省略 MCP 外层消息。修改倍率前，通过读取相机状态取得版本 12。字段定位沿用 [JSON Pointer][pointer]。

```json
{"id":"camera.setZoom","target":"camera-7","catalogRevision":8,"expectedRevision":12,"requestId":"edit-31","args":{"zoom":8}}
```

```json
{"ok":false,"code":"INVALID_ARGUMENT","path":"/args/zoom","expected":{"minimum":0.25,"maximum":4},"retryable":false,"traceId":"t42","revision":12}
```

此时场景不变。将倍率改成 2，换新请求号再调用。成功后按返回的生效步读取相机状态，必要时再请求对应帧的截图。参数错误和版本冲突都需要调整请求，禁止原样循环重试。此流程借鉴 [MCP 工具错误][errors]和 [HTTP 条件更新][conditional]。

### 控制上下文开销

- 工具的外层参数只描述固定信封。不要把所有操作 ID 塞进枚举，也不要将全部操作结构拼成 `oneOf`。单项结构由 `describe` 返回，执行端再按实际 ID 校验。代价是首次使用多一到两次往返，已知有效契约时可直接调用。[MCP 工具定义][tools]、[按需检索实验][search]
- 目录先按权限过滤，再按稳定顺序分页。支持精确 ID、模块前缀和摘要搜索。约束每页条数和序列化字节数。游标绑定查询、授权上下文和目录版本。过期时返回 `STALE_CURSOR`，要求从首屏重查。这是 Crystal 对 [MCP 不透明游标][pages]的应用，嵌套目录拥有自己的游标。
- 详情缓存按授权上下文、目录版本、操作 ID 隔离。模块安装或卸载使目录版本递增。固定入口没有变化时，保持 MCP 的 `tools/list` 不变。仅实际工具集改变时，才按协商版本使用列表变更通知。[MCP 工具列表和通知][tools]

**可复算的对照。** 按 [MCP 工具定义][tools]，用紧凑 JSON 数组只统计最小定义 `{"name":"demo.op0001","inputSchema":{"type":"object"}}`。名称从 `demo.op0001` 连续编号，保持四位数字。固定组只替换为上表三个工具名。两组都省略说明、具体字段、协议外壳和查询结果。

| 操作数 | 每项独立工具，UTF-8 字节 | 三个固定工具，UTF-8 字节 |
| ---: | ---: | ---: |
| 1 | 56 | 177 |
| 100 | 5,501 | 177 |
| 1,000 | 55,001 | 177 |

这是本次研究的合成样本。每项独立工具一列为 `55 × 数量 + 1`。单一操作时固定入口更大。实现后还要测完整工具列表、首屏与详情字节、完成一次任务的总字节和往返数。使用真实客户端时再记录模型消耗，不能从字节数推算固定的 token 节省比例。

## 操作契约与授权

1. **注册时检查。** 用命名空间限定 ID，约定契约版本、输入和输出、读写效果、所需权限、可用条件、回放策略及处理函数。一批扩展先检查重名、缺失处理函数和不支持的结构，再整体发布。卸载时删除该模块全部操作并使旧句柄失效。公开描述只复制可序列化数据。引擎内部可保留高频本地函数，逐帧渲染无须走 JSON。[Bevy 运行时扩展][bevy-discover]、[MCP 工具定义][tools]
2. **跨边界校验。** 入口校验工具信封，处理器前校验操作参数，出口校验结果。指定必填字段、枚举、数值范围、数组长度和拒绝未知字段。校验目标是否存活、归属是否正确以及设备是否支持所需特性。若只实现 JSON Schema 子集，注册时明确拒绝无法执行的约束。禁止自动联网解析引用。[JSON Schema 验证词汇][validation]、[对象属性规则][schema]、[MCP 引用解析规则][base]
3. **由宿主授权。** 身份、可访问世界和授权集来自可信宿主。建议分别授予观察、修改、调试控制和外部副作用权限。只读观察不隐含抓屏、读回缓冲区、暂停模拟或写文件。默认拒绝，按对象复核，限制调用频率、步数、输出大小和运行时长。统一调用工具有写入能力，不能整体标为只读。确认界面应显示内层 ID、目标与实际参数。日志、资源和插件说明当作数据处理，敏感字段先脱敏。[OWASP 授权指南][auth]、[MCP 工具安全要求][security]
4. **区分可见与可用。** 授权允许但缺少硬件特性时，返回 `UNAVAILABLE` 和缺少的特性。无查看权限的项目不出现在搜索、总数和详情里，直接猜 ID 也不能调用。授权变更后立即复核游标、缓存结果和待执行写入。扩展提供的权限声明不能隔离同一进程里任意执行的代码。首版只加载受信模块，远程调用不提供脚本求值或任意加载入口。[MCP 句柄与授权][handles]、[OWASP 授权指南][auth]
5. **写入时防冲突。** 目录版本防止热替换后误调用新处理器，目标版本防止覆盖别人的编辑。在模拟步提交点同时检查两者，版本过期则重新发现或重读状态。若支持重试，以调用者、世界和请求号去重，绑定原始操作与参数，同号异参拒绝。授权复核后，同号同参返回原结果或进行中状态。声明保留窗口。没有原子去重记录时，超时先查状态，避免重复推进或创建对象。[RFC 9110 条件更新][conditional]、[AWS 重试与幂等性实践][retry]

### 接入 MCP 时的版本边界

- [2026-07-28 版][versions]按请求声明协议版本、客户端身份和能力，服务端实现 `server/discover`。普通工具结果含 `resultType`，`tools/list` 还要返回 `ttlMs` 和 `cacheScope`。如需支持 [2025-11-25 版][legacy]，单独验证 `initialize` 握手。声明支持的版本应通过真实客户端往返。仅有内部函数或逐行 JSON 的程序不能据此称为 MCP 服务。
- [stdio 绑定][stdio]按行传输 JSON-RPC，标准输出仅承载协议消息。引擎日志走标准错误或受控的诊断查询。用显式世界句柄关联多次调用，每次访问复核权限。[MCP 状态句柄][handles]
- [MCP 错误分层][errors]区分不存在的工具和已找到工具的执行失败。例如未知的 `crystal.foo` 属于协议错误，`crystal.invoke` 找不到已卸载的操作属于工具执行错误。后者返回 `isError: true`、可供程序读取的 `structuredContent` 和文本兼容结果。声明输出结构时为成功和失败分别留出合法形状。[MCP 工具结果][tools]

## 从出错的一帧追到第一处偏差

- **记录可重放的输入。** 保存引擎与模块版本、资产标识及内容版本、初始快照、固定步长、随机算法与种子。模拟线程按实际生效的 `(tick, sequence)` 记录玩家输入、编辑命令和影响游戏的异步结果。墙钟和异步完成顺序若参与模拟也必须记录。同一种子仍需相同的随机调用顺序。拒绝的请求仅进入审计记录。[Riot 的输入记录实践][inputs]、[统一时钟实践][clock]
- **核对原始运行。** 在隔离世界恢复初态，校验版本，逐步重放。外部写入不重复执行，用已记录的返回值代替。缺少必要结果则报告无法复现。按稳定顺序比较原始运行与回放的模拟状态，保留每步摘要，首个不同的步再输出实体、字段、预期值与实际值。只比较两次回放可能漏掉初次运行独有的偏差。[Riot 的偏差定位实践][diff]
- **关联 GPU 诊断。** 为每次提交保留追踪号、模拟步、渲染帧、通道名和资源标签。创建着色器后查编译消息，记录级别、源码版本、行列和范围，允许无位置消息。已知风险操作用成对错误作用域包围，在提交时绑定追踪号。异步回调可能乱序，不能归到回调时的当前帧。[WebGPU 调试标记][markers]、[编译信息][shader]、[错误作用域][scopes]
- **处理设备丢失。** 未捕获错误事件可能缺报，设备丢失会另行通知。监听 `device.lost`，标记旧设备资源失效，停止提交，给出重建设备或结束运行的状态。诊断记录用有界队列保存，按游标读取并标明丢弃数量。大截图和完整日志按权限另取。[WebGPU 错误与设备丢失][gpu]、[MCP 资源链接][tools]
- **分别判断状态和画面。** 固定构建和执行环境下比较模拟状态。像素验收使用场景基准与容差，并保留分辨率、格式和特性信息。WGSL 对部分浮点运算允许误差。仅在设备启用 `timestamp-query` 时标注 GPU 耗时，缺少时可单列 CPU 耗时。[WGSL 浮点精度][accuracy]、[WebGPU 时间戳查询][timestamp]

## 怎样证实公开能力没有遗漏

以下是针对[研究问题](https://github.com/the-loki/crystal/issues/4)提出的验收门槛。借鉴 [Bevy 远程检查][bevy]和 [Riot 的跨运行对照][diff]，用公开行为验证。

1. 分母来自独立维护的开发者公开操作样例，包含调试操作、2D、3D 和动态扩展。每项有预期结果或状态变化。对照公开导出清单，逐一解释纯计算辅助函数和内部对象为何不计入。不能从被测目录本身生成分母。
2. 在相同权限与设备条件下，逐页遍历并检查全部样例可被发现和描述。用两个相同初态，分别调用开发者接口与智能体入口，两边均须符合预期。报告发现率、描述率和行为一致率，各以通过的适用样例数除以全部适用样例数。列出遗漏、越权、硬件不可用和未测试项。空分母标为未验证。
3. 加载一个测试扩展，验证新操作可用且常驻工具列表逐字节不变。尝试重名注册、跨页卸载和同名重装，验证旧游标和旧版本调用被拒绝。再用只读身份直接提交写入，核对场景和回放日志均未改变。[MCP 工具列表][tools]、[OWASP 权限检查][auth]
4. 分别在 2D、3D 场景录制一段输入并重放。刻意改变一条输入，定位第一处可观察差异。提交无效着色器取得源码诊断，设备丢失后验证旧资源不可继续使用。没有实际 GPU 的测试应单独标为模拟验证。[Riot 偏差定位][diff]、[WebGPU 错误与调试][gpu]

[bevy]: https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/crates/bevy_remote/src/lib.rs#L478-L562
[bevy-discover]: https://github.com/bevyengine/bevy/blob/e715d2d183c4a01b0d105338288f6facd53ae6e8/crates/bevy_remote/src/lib.rs#L656-L671
[search]: https://www.anthropic.com/research/advanced-tool-use
[tools]: https://modelcontextprotocol.io/specification/2026-07-28/server/tools
[errors]: https://modelcontextprotocol.io/specification/2026-07-28/server/tools#error-handling
[pages]: https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/pagination
[security]: https://modelcontextprotocol.io/specification/2026-07-28/server/tools#security-considerations
[handles]: https://modelcontextprotocol.io/specification/2026-07-28/server/tools#stateful-tools
[base]: https://modelcontextprotocol.io/specification/2026-07-28/basic
[versions]: https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning
[legacy]: https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle
[stdio]: https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio
[pointer]: https://www.rfc-editor.org/rfc/rfc6901.html
[conditional]: https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1
[validation]: https://json-schema.org/draft/2020-12/json-schema-validation
[schema]: https://json-schema.org/draft/2020-12/json-schema-core
[auth]: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
[retry]: https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/
[inputs]: https://www.riotgames.com/en/news/determinism-league-legends-implementation
[clock]: https://technology.riotgames.com/node/73
[diff]: https://www.riotgames.com/en/news/determinism-league-legends-fixing-divergences
[markers]: https://www.w3.org/TR/webgpu/#debug-markers
[shader]: https://www.w3.org/TR/webgpu/#gpucompilationmessage
[scopes]: https://www.w3.org/TR/webgpu/#error-scopes
[gpu]: https://www.w3.org/TR/webgpu/#errors-and-debugging
[accuracy]: https://www.w3.org/TR/WGSL/#floating-point-accuracy
[timestamp]: https://www.w3.org/TR/webgpu/#timestamp-query
