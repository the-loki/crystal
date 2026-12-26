# 用真实回放测量竞速、战斗与飞行

在同一台机器上关闭其他重负载任务。按[浏览器验证说明](testing.md)设置 `CHROMIUM_PATH` 后，从仓库根目录运行。标准输出为 JSON。

```sh
pnpm bench:examples --profile native
pnpm bench:examples --profile quality
pnpm bench:examples saltline --profile native
pnpm bench:examples veilward --profile quality
pnpm bench:examples heliograph --profile native
```

两个配置都用 2560×1440 画布。原生档按画布尺寸渲染，质量档先渲染 1707×960 再通过[时域超分](tsr.md)重建。指定配置但省略名称会依次测《风切海岸》《雨幕遗庭》和《日冕荒原》。不传 `--profile` 时，原有单场景和全套命令继续使用 1440×900，这三款游戏也会进入实际比赛、战斗和飞行。

## 怎样确认测到了实战

[采样脚本](../scripts/profile.mjs)用公开操作 `replay.play` 载入 `examples/replays/<名称>.json`，从第一步开始重算模拟。常规采样起点为回放总步数的 52% 四舍五入。脚本每次最多推进 600 步，直到预热起点。此后跟随浏览器动画帧，每次用 `game.step` 推进 1/60 秒并绘制一帧。预热 60 帧后测 120 帧。输出范围为 `(startTick, endTick]`。

- `workload: "race"` 要求前后均在竞速阶段，`distance` 是起止点的赛道里程，单位米，必须增长。
- `workload: "combat"` 要求前后均在游玩阶段，且主角或同一敌人生命下降，或爆发、招架、击杀次数增加。可核对 `stage`、`bursts`、`parries` 和 `kills` 的起止值。
- `workload: "flight"` 要求两端都在空中飞行，排除落地、坠毁和调试跳转，`distance` 必须增长，`leg` 给出航段索引。
- 若更换回放导致窗口未覆盖实际交战、回放提前结束、渲染帧中断、画布尺寸或渲染档位不符、发生资源拒绝，命令会失败。比较两轮数据前请确认回放、起止步数和机位一致。

## 怎样读结果

每栏时间分别计算 P50 和 P95，按最近秩取样，单位毫秒。`systemsMs` 包括等待物理 Worker，`cpuEncodeMs` 统计绘制插件在 CPU 上编码的时间，`gpuMs` 统计当前编码器首尾时间戳之间的 GPU 时间。只使用 `gpuSamples.ready` 中有效的 GPU 样本，缺少时间戳时返回 `null`。各栏可能重叠，且未覆盖浏览器合成和屏幕呈现。不能用各栏之和或任一栏的倒数推算实际帧率。

`ram` 和 `vram` 以字节报告[资源账本](resources.md)登记的载荷。最小值和最大值来自测量区间每帧结束时，`peak` 还包括加载、定位和预热。预算见 `budget`。浏览器进程、驱动和未登记的资源另计。

## 对照几何模式

```sh
pnpm bench:examples --profile native --geometry compare
pnpm bench:examples saltline --profile quality --geometry compare
pnpm bench:examples veilward --profile native --geometry default
```

`--geometry compare` 对每款游戏依次新开页面运行 `classic`、`default` 和 `full`，也可以单独指定任一模式。经典模式按距离切换已有模型，默认模式使用按需分块，全高模模式把相同实例都换成原始高模。每组共用一份回放，逐项核对两端的游戏状态和渲染分辨率。飞行游戏的固定网格直接取自分块模型的深度 4 和所有叶子。省略场景名时测三款游戏，省略 `--profile` 时仍用 1440×900。

仅 `--geometry` 系列改用近景窗口。竞速从全程 63% 开始，当前回放对应第 1799 至 1919 步，车辆驶过约 1205 至 1305 米处的岩壁。战斗从 32% 开始，对应第 1052 至 1172 步，主角在桥头击杀守卫并进入石庭。飞行取 30.6% 处的风暴脊山坡，当前回放从第 6531 步到 6651 步，约 619 米。更换录像后需复核分段和机位。

预热前半段每隔四帧等待一次当前请求完成，使层级有机会逐层细化。采样窗口两端通过 `stage.geometry.settle`、`stage.geometry.stats` 或游戏自身的 `race.stats`、`ward.stats` 取数。中间连续 120 帧正常推进，不插入诊断读回。新页在下一帧可见，端点的绘制统计对应已提交的上一帧，驻留统计包含后续刚完成的请求。

- `geometry.camera.triangles` 给出窗口开始和结束时参与对照的岩壁或岩石三角形数。两端值不能代表整段的平均值。整帧 GPU 用时包含其余场景、阴影、后处理和界面。
- 默认模式另报 `shadow`、`errorPixels`、`shadowErrorPixels` 和 `skippedFeedback`。相机及阴影的 `fallback` 标出缺少子页时沿用祖先的次数，`heap.budgetLimited` 反映因空间不足无法细化的请求。若发生反馈跳过，端点计数可能来自更早完成的帧。
- `heap.residentBytes` 表示当前驻留页的有效载荷，`heap.maxBytes` 是已分配显存堆的总容量。整场景显存以 `vram` 栏为准，包含堆、层级表及其他资源。
- `geometry.transfer` 按浏览器记录汇总本次页面全部 `.glb.gz` 和 `.cgb` 请求条目与编码后响应体字节。默认模式还用 `io` 单列分块加载器累计接收的字节、数据块请求数及缓存大小。`windowBytes`、`windowLoads` 是两次采样之间的增量。目录占用计入下载量，加载器的 `loads` 只计数据块。
- `vsClassic` 将当前模式减去同一场景的经典模式，列出两端的三角形数差值、采样窗口内最大显存用量差值和 GPU P50 / P95 差值。GPU 时间戳缺失时差值也为 `null`。建议多次重复，结合画面检查和全高模数据判断质量与开销。

## 一次硬件实测

Linux 无头 Chrome 159.0.8154.6，NVIDIA GeForce RTX 5090 D v2，驱动 620.85.02。下表每行取得 120 个有效 GPU 样本。时间栏按 P50 / P95 排列，峰值和预算用 MiB。两款游戏各自的 RAM 预算为 512，VRAM 预算为 1700。

| 负载       |          系统 |      CPU 编码 |           GPU | RAM 峰值 | VRAM 峰值 |
| ---------- | ------------: | ------------: | ------------: | -------: | --------: |
| 竞速，原生 | 0.505 / 0.655 | 3.035 / 3.705 | 4.338 / 5.123 |    204.6 |     589.9 |
| 竞速，质量 | 0.525 / 0.625 | 3.195 / 3.880 | 3.934 / 4.555 |    204.6 |     525.6 |
| 战斗，原生 | 0.130 / 0.185 | 2.970 / 4.310 | 3.955 / 4.604 |     29.1 |     483.9 |
| 战斗，质量 | 0.135 / 0.205 | 3.105 / 4.040 | 3.244 / 4.209 |     29.1 |     421.4 |

竞速回放共 2855 步，采样从第 1485 步后到第 1605 步，里程从 943.36 增至 1038.63 米。战斗回放共 3287 步，采样从第 1709 步后到第 1829 步，全程位于首领战，爆发次数从 2 增至 3。这些数字仅覆盖本次回放片段和硬件环境。
