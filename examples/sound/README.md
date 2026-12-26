# 给示例接入音效

`@crystal/example-sound` 是示例共用的浏览器辅助包。游戏直接使用 [`@crystal/audio`](../../docs/audio.md) 也可以。以[《潮光》](../tidelight/sounds.ts)为例，收集、冲刺、被蜇均由玩法系统发出步内事件。声音在同一步的 `late` 阶段消费这些事件。静音时跳过声音系统，不消耗玩法随机数。

```ts
import { soundscape, transient } from "@crystal/example-sound";

const audio = soundscape(engine, {
  button: {
    box: () => ({ x: innerWidth - 62, y: 18, size: 42 }),
    ink: "#ffeedb",
    rim: "#e6ca88ab",
    glass: "#102233dd",
  },
  clips: {
    breeze: { kind: "wind", seed: 381, seconds: 4 },
    bump: transient(49, { length: 0.22, from: 280, to: 61, noise: 0.8 }),
  },
  ambience: "breeze",
  run({ events }, play) {
    for (const { value } of events.read(impact))
      play({ clip: "bump", volume: 0.7, pan: value.pan });
  },
});

engine.use({
  ...scene,
  systems: [...scene.systems, audio.system],
  operations: [...scene.operations, ...audio.operations],
  async dispose() {
    await audio.dispose();
    await scene.dispose?.();
  },
});
```

示意中的 `impact` 是游戏声明的 `event<{pan:number}>`，声像取值为 −1 到 1。`scene` 为已有呈现模块，保留原插件名和顺序，旧录像仍可装载。若有拍照模式，在绘制时调用 `audio.visible(!photo)`。有侧边留白时用 `showControls()` 判断是否需要为开关预留空间。示例集的内嵌回放和录制页不展示该控件。

- 普通浏览器页面首次进入静音。点击开关、聚焦后按空格或 Enter，或直接按 V，才会创建或恢复实时音频上下文。按 Esc 收起音量条。关闭开关挂起音频上下文，Agent 操作无法解锁。
- 图标位置按 CSS 像素给出，窗口尺寸改变时重算。`clips` 可接收已有的 `AudioBuffer`、引擎生成器参数，或由 `transient` 合成的短促冲击和气泡。各声部使用独立种子，长度、起始偏移与起音时间均用秒，扫频与低通截止频率用 Hz。
- 默认主音量为 75%。`play` 使用 `fx` 分组，可选的 `ambience` 循环使用 `bed` 分组。源缓冲按解码后的 PCM 大小计入 `engine.resources`。用 `audio.status` 查已注册片段、混音状态和活跃声源。
