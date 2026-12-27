# Crystal · 原生 2560×1440 试玩

本目录保存带声音的 H.264 观看版和对应的键盘、鼠标输入。视频来自 WebGPU 交换链逐帧读回，使用游戏的固定时间步和离线双声道音效。视频中的 60 fps 是导出采样率。请单独测量实时性能。

| 游戏 | 运行版本 | 操作和结果 | 帧数 |
| --- | --- | --- | --- |
| [千灯山](momiji.mp4) | [场景](https://github.com/the-loki/crystal/tree/fb802ff2567c79418708974d4b955d406516885c/examples/momiji) | [三处祈愿灯、月夜烟花](inputs/momiji.json) | 926 |
| [宵祭](pinball.mp4) | [场景](https://github.com/the-loki/crystal/tree/fb802ff2567c79418708974d4b955d406516885c/examples/pinball) | [蓄力、右挡板回击、5,825 分](inputs/pinball.json) | 744 |
| [潮光](tidelight.mp4) | [场景](https://github.com/the-loki/crystal/tree/fb802ff2567c79418708974d4b955d406516885c/examples/tidelight) | [三关 18 枚星贝、三颗心](inputs/tidelight.json) | 1,148 |
| [风切海岸](saltline.mp4) | [场景](https://github.com/the-loki/crystal/tree/5e008e2619dd71a60d75da7498fa4ba17401ba53/examples/saltline) | [驾驶辅助开启，9 道门，36.189 秒夺冠](inputs/saltline.json) | 2,855 |
| [雨幕遗庭](veilward.mp4) | [场景](https://github.com/the-loki/crystal/tree/5e008e2619dd71a60d75da7498fa4ba17401ba53/examples/veilward) | [S 级通关，击败 6 名敌人，11 次弹反，15 连击，零倒地](inputs/veilward.json) | 3,287 |

在对应的运行版本中，可用 `node scripts/record.mjs momiji ./my-movie.mp4 --audio --tape ./video/inputs/momiji.json` 复现。若在主分支运行，请先单独保存表格所链接的输入 JSON 并将路径传给 `--tape`。原始模拟在浏览器暂停状态下用真实键盘、鼠标事件和固定步推进，不直接写玩法状态。硬件、浏览器和物理库版本可能影响重放。

## 日冕荒原 · 天空试验

[14 秒无声录像](heliograph-clouds.mp4) · [六个机位](heliograph-clouds.jpg) · [天空与风暴参数](https://github.com/the-loki/crystal/blob/c10973e7f39bcd8eaa47cdb6f53c1f2436790128/docs/sky.md)

独立的渲染试验，从日出、盐湖、风暴脊、云砧、穿云到日全食，共 840 帧。使用场景内相机和单独调节的日照与云量，按 60 Hz 更新天空。游戏航线与该试验的相机路径不同。

## 日冕荒原 · 六站飞行

[运行版本](https://github.com/the-loki/crystal/tree/a73c03683f723fe372e5d5386a7d94fb074746eb/examples/heliograph) · [完整输入](inputs/heliograph.json) · [原声轨](heliograph.m4a)

机坪出发，连续完成六站收集并观测日全食。本次使用领航，航程 82.18 千米，评级 A。全程 355.7 秒，21,342 帧。下方文件按时间切分，包含立体声。画面中有闪电。

| 章节 | 视频帧 | 时长 |
| --- | --- | --- |
| [00:00 · 研究机起飞 · 盐湖负荷站](heliograph-01.mp4) | 1–1860 | 31 秒 |
| [00:31 · 穿越沙丘 · 鸣沙海](heliograph-02.mp4) | 1861–4860 | 50 秒 |
| [01:21 · 雷雨进近 · 风暴脊](heliograph-03.mp4) | 4861–8280 | 57 秒 |
| [02:18 · 云下俯冲 · 穿越泄洪城](heliograph-04.mp4) | 8281–11400 | 52 秒 |
| [03:10 · 峡谷桥下 · 风门峡](heliograph-05.mp4) | 11401–14640 | 54 秒 |
| [04:04 · 逆光爬升 · 旋井矿区](heliograph-06.mp4) | 14641–17460 | 47 秒 |
| [04:51 · 光热塔与镜阵 · 日冕观测站](heliograph-07.mp4) | 17461–20160 | 45 秒 |
| [05:36 · 日全食与飞行报告](heliograph-08.mp4) | 20161–21342 | 19.7 秒 |

在此目录下载八段 MP4、[时间线](heliograph.ffconcat)和原声轨后，运行以下命令可合并成连续视频。该命令沿用原有视频流和整段录制的 AAC。音轨和首帧均从零开始。

```sh
ffmpeg -copyts -f concat -i heliograph.ffconcat -i heliograph.m4a -map 0:v:0 -map 1:a:0 -c copy -movie_timescale 48000 -movflags +faststart flight.mp4
```

## 日冕荒原 · 全域短片

[观看短片](heliograph-reel.mp4) · [场景及相机版本](https://github.com/the-loki/crystal/tree/5134aedb72bd3719952ed35052823be6a1ef858d/examples/heliograph) · [相机输入](inputs/heliograph-reel.json)

在游戏世界中切换 22 个实时镜头。夜市、泄洪闸、彩池、迁飞、列车、岩壁和日食均取自全域巡览。按镜头选取起始位置和时段，隐藏界面并保留环境声。画面包含闪电。时长 57.4 秒，共 3,444 帧。连续飞行及任务结算见上方六站飞行。

在对应版本根目录使用游戏自带的相机输入导出。

```sh
node scripts/record.mjs heliograph tour.mp4 --audio --tape examples/heliograph/tour/reel.json
```
