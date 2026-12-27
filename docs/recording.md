# 把输入录像导出为视频

[查看日冕荒原、风切海岸与雨幕遗庭的实机画面](game-captures.md)。

在仓库根目录运行。需要已安装工作区依赖、可用的 WebGPU Chromium、本机 `ffmpeg` 与 `ffprobe`。如需指定浏览器，先将 `CHROMIUM_PATH` 设为本机可执行文件的路径。目标目录须已存在并支持硬链接。工具只创建新文件，已有同名文件会保留。

```sh
node scripts/record.mjs momiji ./momiji.mp4
node scripts/record.mjs pinball ./pinball.mp4
node scripts/record.mjs tidelight ./tidelight.mp4
```

默认把 `examples/replays/<场景>.json` 的完整操作导出为 **2560 × 1440、60 fps** 的静音 H.264 MP4。视频只含 WebGPU 画布和游戏绘制的 HUD。玩家在《千灯山》按下拍照键隐藏 HUD 的动作也会保留。不会采集桌面、其他页面、麦克风或实时键鼠输入。

要保留游戏的程序音效，加上 `--audio`。例如下面的命令会把点灯、风声与烟花一并导出。

```sh
node scripts/record.mjs momiji ./festival.mp4 --audio
```

[日冕荒原](../examples/heliograph/README.md)的[六站回放](../examples/replays/heliograph.json)有 21,342 步。可用 `node scripts/record.mjs heliograph crossing.mp4 --audio` 导出 355.7 秒的飞行。若只想检查声音，运行 `node examples/heliograph/audio/test/mix.browser.mjs`。

## 指定输入和画质

| 参数                   | 用法                                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--tape ./my-run.json` | 使用自己的[输入录像](agent.md#让智能体录制和重放)。只保存 `replay.finish` 返回的 `value`，用紧凑的 UTF-8 JSON 写入本地普通文件，最多 128 KiB，至少包含一步。 |
| `--fps 30`             | 可选 30 或 60。模拟频率须为所选帧率的整数倍。                                                                                                                |
| `--frames 90`          | 只导出前 90 帧。超出录像长度时拒绝导出。                                                                                                                     |
| `--size 1920x1080`     | 指定原生画布像素。宽高须为正偶数，单边至多 4096，面积至多 4096 × 2160。若游戏限制了画布尺寸，工具将报告实际尺寸并退出。                                      |
| `--encoder h264_nvenc` | 用支持 NVENC 的本机显卡和 FFmpeg，采用 p6、VBR、CQ 16。默认 `libx264` 使用 medium、CRF 16。                                                                  |
| `--audio`              | 加入 48 kHz 双声道 AAC 音轨，目标码率 192 kbit/s。需要游戏已接入离线混音，并且本机 FFmpeg 支持 AAC 编码。                                                    |

输入录像须符合场景注册的 `maxTicks`（默认 3,600 步），并同时满足导出工具的两项上限，最多 36,000 步且不超过 600 秒。60 Hz 场景放宽至 36,000 步时最多可导出 600 秒，120 Hz 场景在相同步数下最多 300 秒。`--frames` 只截取已通过校验的录像。导出前会探测 `stage.geometry.settle` 和 `terrain.relief.settle`。如果存在流送资源，录制器在第零步重新绘制十二次，每次等待已提交的请求。预热帧不写进视频，不消耗玩家输入。

例如，在 30 fps 下导出自录挑战的前 3 秒。

```sh
node scripts/record.mjs pinball ./challenge.mp4 --tape ./my-run.json --fps 30 --frames 90
```

## 从游戏事件复现声音

六个示例使用[同一套声音接入方式](../examples/sound/README.md)。录制进程在独立页面创建 `OfflineAudioContext`，游戏把原有音效送入该上下文。普通页面的本地手势限制保持不变，URL 与 Agent 均没有解锁操作。录制服务也禁止麦克风、摄像头和屏幕捕获。音量按钮属于浏览器辅助控件，不会被录进画面。

第 `tick` 步的音效从 `(tick - 1) / hz` 秒开始。每声道样本数固定为 `frames × 48000 / fps`，与浏览器实际渲染耗时无关。尾部最多用 12 毫秒淡出，在视频终点截断余音。如果整段峰值超过 0.86，会等比例降低两声道的音量。自录输入不触发音效时，静段会保留。

最后一帧传完后，本地服务只接收一次精确长度的同源浮点 PCM。FFmpeg 复制原有画面流并封装音轨，`ffprobe` 核对 AAC 格式、声道、采样率、零起点与时长，时长误差最多容许一个 AAC 帧。成功时 JSON 中的 `audio` 给出 `sampleRate`、`channels`、每声道样本数 `samples` 以及 AAC 编码前的采样峰值 `peak`。没有 `--audio` 时不生成音轨。

## 帧数与验证

工具在独立浏览器中打开所选场景的 `?paused` 页面，通过 `replay.play` 的 `mode: "load"` 校验并装入输入。每帧只调用一次 `game.step`。从第 1 帧开始，第 `i` 帧读取第 `min(i × hz / fps, endTick)` 步提交的 WebGPU 纹理。末段不足一帧时仍呈现终点，完整导出共 `ceil(endTick × fps / hz)` 帧。

**帧率是视频的采样率。** 录制耗时还包含像素读回、传输、编码与校验。评估实时性能时请另做[逐场景采样](testing.md#逐场景采样)。固定输入和模拟步便于重复检查，不保证跨硬件的物理与像素逐位相同。

本地服务仅监听 `127.0.0.1` 的临时端口。页面限于本机同源资源，原始像素经校验来源、随机路径及帧长的请求逐帧送入编码器。脚本拒绝全黑帧和 GPU 报错。完成后 `ffprobe` 解码核对画面尺寸、帧数、时长、帧率、H.264、YUV 4:2:0 和 BT.709 有限范围标记，通过后才发布文件。标准输出给出一行 JSON，包含最终模拟步 `tick`、帧数 `frames` 和时长 `duration`（秒）。按 Ctrl+C 可中止录制并清理临时文件。

`pnpm check` 检查参数、文件与回环服务。运行 `node --test scripts/record.browser.mjs` 另测真实游戏、像素变化、末步、错误恢复、中断清理、立体声音轨及相同输入在两种帧率下的音频一致性。

## 试玩录像

### 日冕荒原

[下载全域短片 · 57.4 秒](https://raw.githubusercontent.com/the-loki/crystal/25f70516aff0defaba1147c971d2d8ee21ef5c1f/video/heliograph-reel.mp4?raw=1) · [全域短片输入](https://github.com/the-loki/crystal/blob/25f70516aff0defaba1147c971d2d8ee21ef5c1f/video/inputs/heliograph-reel.json) · [六站飞行输入](https://github.com/the-loki/crystal/blob/3e6f9a2241208d97d8046c29d21caa27d5092360/video/inputs/heliograph.json) · [校验值](https://github.com/the-loki/crystal/blob/25f70516aff0defaba1147c971d2d8ee21ef5c1f/video/SHA256SUMS)

两次录制均使用 **2560 × 1440 原生画布、每秒 60 帧、48 kHz 双声道**。画面含短暂闪电。实际游戏可用 [关闭闪光的入口](http://127.0.0.1:4173/heliograph/?lightning=off)。

- [全域短片](https://github.com/the-loki/crystal/tree/5134aedb72bd3719952ed35052823be6a1ef858d/examples/heliograph)选取 22 条相机路径各一段，在游戏内切换机位和时段，保留环境声。共 3,444 帧。完整巡览在机坪按 J 开启，每轮 214 秒。
- [六站飞行](https://github.com/the-loki/crystal/tree/a73c03683f723fe372e5d5386a7d94fb074746eb/examples/heliograph)从机坪到日食观测和结算连续推进，保留 HUD、原声与操作。使用领航和六次按住空格的输入，航程 82.18 公里，8,653 分，评级 A。共 21,342 帧，355.7 秒。这次录制早于闸道和湖岸的最后一轮细化。
- [八项委托](../examples/heliograph/survey/assignments.json)提供连续 27,424 步输入。运行 `pnpm dev` 后在[示例集](http://127.0.0.1:4173/#heliograph)打开「通关回放」，可在三段输入之间切换。

#### 完整飞行分章

每段可单独观看。帧号从 1 计，起始时间相对整段飞行。文件保存在独立媒体分支。

| 章节                                                                                                                                                           | 视频帧      | 时长    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------- |
| [00:00 · 研究机起飞 · 盐湖负荷站](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph-01.mp4?raw=1)   | 1–1860      | 31 秒   |
| [00:31 · 穿越沙丘 · 鸣沙海](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph-02.mp4?raw=1)         | 1861–4860   | 50 秒   |
| [01:21 · 雷雨进近 · 风暴脊](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph-03.mp4?raw=1)         | 4861–8280   | 57 秒   |
| [02:18 · 云下俯冲 · 穿越泄洪城](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph-04.mp4?raw=1)     | 8281–11400  | 52 秒   |
| [03:10 · 峡谷桥下 · 风门峡](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph-05.mp4?raw=1)         | 11401–14640 | 54 秒   |
| [04:04 · 逆光爬升 · 旋井矿区](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph-06.mp4?raw=1)       | 14641–17460 | 47 秒   |
| [04:51 · 光热塔与镜阵 · 日冕观测站](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph-07.mp4?raw=1) | 17461–20160 | 45 秒   |
| [05:36 · 日全食与飞行报告](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph-08.mp4?raw=1)          | 20161–21342 | 19.7 秒 |

把上面八个文件与[合并清单](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph.ffconcat)和[整段 AAC 音轨](https://raw.githubusercontent.com/the-loki/crystal/3e6f9a2241208d97d8046c29d21caa27d5092360/video/heliograph.m4a)保存到同一目录，保留原文件名。以下命令直接封装原始视频流并让音画从零开始。

```sh
ffmpeg -v error -copyts -f concat -i heliograph.ffconcat -i heliograph.m4a -map 0:v:0 -map 1:a:0 -c copy -movie_timescale 48000 -movflags +faststart flight.mp4
```

合并后逐帧检查了时间戳和音画时长。全程音轨在编码前每声道 17,073,600 个采样。对照各自导出原片，八章合并画面与短片的整体 SSIM 分别为 0.9895 和 0.9849。此数值只反映观看版的转码损失。

#### 在仓库中导出

先前的录制版本由上方链接固定。要检查当前版本，可从仓库根目录分别运行下列命令。

```sh
node scripts/record.mjs heliograph flight.mp4 --audio
node scripts/record.mjs heliograph reel.mp4 --audio --tape examples/heliograph/tour/reel.json
node scripts/record.mjs heliograph assignments.mp4 --audio --tape examples/heliograph/survey/assignments.json
```

### 风切海岸与雨幕遗庭的完整试玩

| 从原片取出的画面                                                                                                                                                      | 下载 2560 × 1440、60 帧、双声道录像                                                                                                                                                                             | 重放同一段操作                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![加速驶离发车区](images/saltline-movie.webp)](https://raw.githubusercontent.com/the-loki/crystal/6d958bffad7e6f1f49513e80b709863dddedbf64/video/saltline.mp4?raw=1) | [风切海岸 · 47.58 秒，92.0 MiB](https://raw.githubusercontent.com/the-loki/crystal/6d958bffad7e6f1f49513e80b709863dddedbf64/video/saltline.mp4?raw=1) · 辅助驾驶开启，依次通过九道门，36.189 秒夺冠             | [2,855 帧的输入](https://github.com/the-loki/crystal/blob/6d958bffad7e6f1f49513e80b709863dddedbf64/video/inputs/saltline.json) · [使用的场景](https://github.com/the-loki/crystal/tree/5e008e2619dd71a60d75da7498fa4ba17401ba53/examples/saltline) |
| [![内殿的守时者](images/veilward-movie.webp)](https://raw.githubusercontent.com/the-loki/crystal/6d958bffad7e6f1f49513e80b709863dddedbf64/video/veilward.mp4?raw=1)   | [雨幕遗庭 · 54.78 秒，91.9 MiB](https://raw.githubusercontent.com/the-loki/crystal/6d958bffad7e6f1f49513e80b709863dddedbf64/video/veilward.mp4?raw=1) · 击败六名敌人，弹反 11 次，最长 15 连击，零倒地取得 S 级 | [3,287 帧的输入](https://github.com/the-loki/crystal/blob/6d958bffad7e6f1f49513e80b709863dddedbf64/video/inputs/veilward.json) · [使用的场景](https://github.com/the-loki/crystal/tree/5e008e2619dd71a60d75da7498fa4ba17401ba53/examples/veilward) |

两段都在上述版本中以原生 2560 × 1440 回放输入，每个模拟步渲染一帧，包含开始界面和结算。赛车途中切换到车头机位再切回追车机位。运行 `node scripts/record.mjs saltline ./race.mp4 --audio --size 2560x1440 --fps 60 --encoder h264_nvenc` 可重新导出。战斗使用场景名 `veilward`。没有 NVENC 时省略编码器参数即可。

控制单个下载文件的体积时，保留原 AAC 音轨，采用 x264 双遍编码，平均目标分别为 15.8 和 13.8 Mbps。和导出原片逐帧比较，视频整体 SSIM 分别为 0.975 和 0.944。两段均检查解码后的帧数、分辨率、色彩与音画时长。赛车倒计时 4.57 至 5 秒的机位几乎静止，逐帧核对可见观众和环境仍在变化。可下载[校验值](https://github.com/the-loki/crystal/blob/6d958bffad7e6f1f49513e80b709863dddedbf64/video/SHA256SUMS)对照。另见[两个游戏的原片截图与迭代对比](game-captures.md)。

### 千灯山、宵祭与潮光

在[此版本](https://github.com/the-loki/crystal/tree/fb802ff2567c79418708974d4b955d406516885c)的 Chromium 中，用键盘和鼠标操作 2560×1440 原生画布。每个场景在暂停模式中由固定步推进，保存操作与最终步数，再用同一版本逐帧渲染。未启用分辨率重建。输出为每秒 60 帧、BT.709 SDR、双声道 AAC 48 kHz。每帧带游戏当时显示的 HUD。声音偏好控件属于页面，录制时隐藏。视频帧率由采样时钟决定，独立于机器的实时帧率。

| 视频与代表帧                                                                                                                                                          | 游玩记录                                                                                                                                                                         | 输入                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [![千灯山月夜烟花](images/momiji-movie.webp)](https://raw.githubusercontent.com/the-loki/crystal/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/momiji.mp4?raw=1)     | [千灯山 · 15.43 秒](https://raw.githubusercontent.com/the-loki/crystal/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/momiji.mp4?raw=1) · 三处祈愿灯，按 P 后拍摄夜间烟花        | [926 步，926 帧](https://github.com/the-loki/crystal/blob/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/inputs/momiji.json)        |
| [![宵祭右拨板回击后](images/pinball-movie.webp)](https://raw.githubusercontent.com/the-loki/crystal/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/pinball.mp4?raw=1) | [宵祭 · 12.40 秒](https://raw.githubusercontent.com/the-loki/crystal/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/pinball.mp4?raw=1) · 空格蓄力、右拨板回击，最终 5,825 分     | [1,487 步，744 帧](https://github.com/the-loki/crystal/blob/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/inputs/pinball.json)     |
| [![潮光月影回廊](images/tidelight-movie.webp)](https://raw.githubusercontent.com/the-loki/crystal/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/tidelight.mp4?raw=1) | [潮光 · 19.13 秒](https://raw.githubusercontent.com/the-loki/crystal/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/tidelight.mp4?raw=1) · 点击目标，空格冲刺，三颗心、18 枚星贝 | [1,148 步，1,148 帧](https://github.com/the-loki/crystal/blob/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/inputs/tidelight.json) |

视频与[校验清单](https://github.com/the-loki/crystal/blob/ff0673eaf38447889d66ce8f224bc73aef76fe26/video/SHA256SUMS)保存在独立媒体分支，不会进入应用包。点击帧图或游戏名可下载 MP4。示例集的内置通关回放另有精简输入，使用上表输入才能复现这些镜头及结算停留时间。验收时用 ffprobe 解码并核对视频帧数、色彩、画布尺寸和音轨长度，随后从 GitHub 重新下载并逐字节比对。
