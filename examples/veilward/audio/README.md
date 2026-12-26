# 雨幕遗庭的声音

所有声部都在本地合成。雨点和瀑布用左右独立的噪声与水滴组成，桥上会加重水流。配乐以每分钟 96 拍对齐，弓弦和钟声铺底，探索时留出笛声，接敌后加入鼓点。首领进第二阶段会加强低音断奏，主角生命低于 38% 时加入随伤势加快的心跳。

## 接入

在发出动作事件的系统之后注册音频模块。它在 `late` 阶段读取当前步事件，使用宿主的固定步时间。

```ts
import { chime, createWardAudio } from "./audio/index.ts";

const audio = createWardAudio(engine, (world) => world.singleton(scene));
engine.use(audio);
```

这里的 `scene` 是游戏已有的 `WardMix` 组件。也可以在回调内从多个组件读取字段。传入 `phase`、`stage`、`health`、`bossPhase`、`speed` 和 `time`。生命值用 0 到 1，首领阶段用 0、1、2，速度用米每秒，时间用模拟秒。

```ts
// 在动作或命中判定所在的系统中发出
events.emit(chime, { kind: "parry", pan: -0.35, power: 0.92 });

// 在宿主的界面状态变化时更新
audio.visible(paused || phase !== "play");
audio.paused(paused);
```

`CueKind` 包含 27 种动作和环境事件。脚步用 `step`，远雷用 `thunder`，招式风暴用 `storm`，落雷用 `lightning`。`pan` 从左侧 −1 到右侧 1，默认居中。`power` 从 0 到 1，默认 1。同一步的同类事件保留最强一次，各类按优先级最多取三种。短时间连续命中会合并，重要提示会暂时压低环境和配乐。

## 播放和录制

顶层页面默认静音。点击右上角扬声器或按 V 开启。隐藏按钮后仍可按 V。暂停会淡出鼓点、低音断奏、笛声和心跳，保留水声和弓弦钟声。独立录制沿用示例的 `crystalOfflineMix`，按模拟步安排声音，忽略现场暂停。

Agent 调用 `audio.status` 时传入 `{ limit: 64 }` 可查看全部声片和声部。用 `audio.mix` 分别调整 `music`、`weather`、`fx` 或 `master`。实时播放需要玩家手势解锁。

初始化同步合成 16 kHz PCM，先向引擎预留 12 MiB 临时 RAM。生成完由混音器为 34 个声片登记 11,191,680 字节。常驻循环占用 24 个可用声部中的 7 个。执行 `await engine.unuse("veilward.audio")` 或销毁引擎即可释放音频资源。

## 验证

从仓库根目录运行。浏览器测试在真实引擎中用固定步事件模拟一段 105 秒的遭遇战，检查离线左右声道、峰值、掉声和内存释放，另测实时解锁和暂停。

```sh
node --conditions=crystal --test 'examples/veilward/audio/test/*.test.ts'
node --test examples/veilward/audio/test/audio.browser.mjs
```
