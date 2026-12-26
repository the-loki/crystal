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
