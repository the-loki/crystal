# Crystal · 实机回放资料

[在示例集中播放](http://127.0.0.1:4173/)前，请在[主分支](https://github.com/the-loki/crystal)运行 `pnpm dev`。选择游戏后打开「通关回放」。当前版本的回放随主分支更新。

这里保留的是归档输入。以下 JSON 文件记录了固定时间步下的操作，可以配合对应版本核对游戏状态。

| 游戏 | 输入 |
| --- | --- |
| 千灯山 | [三处祈愿灯与月夜烟花](inputs/momiji.json) |
| 宵祭 | [右挡板回击](inputs/pinball.json) |
| 潮光 | [三关 18 枚星贝](inputs/tidelight.json) |
| 风切海岸 | [九道门与冲线](inputs/saltline.json) |
| 雨幕遗庭 | [首领战](inputs/veilward.json) |
| 日冕荒原 | [六站飞行](inputs/heliograph.json) · [原版巡览](inputs/heliograph-reel.json) |

日冕荒原还保留[天空试验截图](heliograph-clouds.jpg)和[独立音轨](heliograph.m4a)。在仓库根目录用 `sha256sum --check video/SHA256SUMS` 核对数据。
