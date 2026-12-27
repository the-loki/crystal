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

## 实机回放

在仓库根目录执行 `pnpm dev`，点击游戏名打开示例集，再点「通关回放」。播放器会用当前引擎逐步执行表中的输入。可在[实机画面对照](game-captures.md)中查看 2560 × 1440 的关键帧。

| 游戏                                          | 回放输入                                                                                                                                                         | 实机画面                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| [日冕荒原](http://127.0.0.1:4173/#heliograph) | [六站勘测](../examples/replays/heliograph.json) · [八项委托](../examples/heliograph/survey/assignments.json) · [全域短片](../examples/heliograph/tour/reel.json) | [飞越潮汐门](../examples/previews/heliograph-narrows.webp) |
| [风切海岸](http://127.0.0.1:4173/#saltline)   | [夺冠](../examples/replays/saltline.json)                                                                                                                        | [发车区](images/saltline-movie.webp)                       |
| [雨幕遗庭](http://127.0.0.1:4173/#veilward)   | [挑战守时者](../examples/replays/veilward.json)                                                                                                                  | [内殿](images/veilward-movie.webp)                         |
| [千灯山](http://127.0.0.1:4173/#momiji)       | [点亮祈愿灯](../examples/replays/momiji.json)                                                                                                                    | [月夜烟花](images/momiji-movie.webp)                       |
| [宵祭](http://127.0.0.1:4173/#pinball)        | [弹珠挑战](../examples/replays/pinball.json)                                                                                                                     | [右拨板回击](images/pinball-movie.webp)                    |
| [潮光](http://127.0.0.1:4173/#tidelight)      | [星贝收集](../examples/replays/tidelight.json)                                                                                                                   | [月影回廊](images/tidelight-movie.webp)                    |

《日冕荒原》可从播放器标题旁的菜单切换输入。全域短片在游戏内依次播放 23 个机位的片段，共 3,804 步，约 63.4 秒。六站勘测和八项委托可查看完整飞行。需要自行选取机位时，在[机坪](http://127.0.0.1:4173/heliograph/)按 J 启动[全域巡览](../examples/heliograph/README.md#全域巡览)。画面含短暂闪电，可用[关闭闪光的入口](http://127.0.0.1:4173/heliograph/?lightning=off)。
