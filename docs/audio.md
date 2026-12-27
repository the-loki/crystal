# 游戏声音

`@crystal/audio` 是可选模块。游戏通过步内事件发出声音请求，混音器负责播放和回收。是否解锁了扬声器、当前有几个声源，都不应影响得分、碰撞或随机数序列。

## 接入

下面的 `engine` 是已有引擎实例，`enableSound` 是游戏界面提供的启用声音按钮。

```ts
import { Mixer, audioPlugin, sound } from "@crystal/audio";

const audio = new Mixer({
  memory: engine.resources,
  volume: 0.55,
  groups: { effects: 0.8, sea: 0.3 },
  voices: 24,
});
audio.add("surf", { kind: "wave", seconds: 4, seed: 51 });
audio.add("knock", { kind: "impact", seed: 17 });
engine.use(audioPlugin(audio));

enableSound.addEventListener("click", async (event) => {
  if (await audio.unlock(event)) {
    enableSound.disabled = true;
    audio.play("surf", { group: "sea", loop: true, fadeIn: 0.6 });
  }
});
```

在玩法系统的 `run({ events })` 中，碰撞发生时执行 `events.emit(sound, { clip: "knock", group: "effects", pan: -0.3 })`。插件名为 `audio`，在 `late` 阶段读取本步已发布的声音请求。同属 `late` 的发声系统需先注册。调用 `await engine.unuse("audio")` 时，混音器会释放音源、分组、额外输出和内存预算。

若需保持已有[输入录像](agent.md#让智能体录制和重放)的插件顺序，在原有呈现模块中调用一次 `audio.step(step)`，将 `...audioOperations(audio)` 加到模块的 `operations`，并在卸载时调用 `await audio.dispose()`。这种接入方式无需再安装 `audioPlugin`。

## 从输入到扬声器

- 浏览器可能暂停自动播放的 Web Audio。请在玩家点击或按键的处理函数内直接调用 `unlock(event)`。混音器拒绝合成事件，实时上下文按需创建或恢复。解锁前或上下文暂停时发生的播放请求会被丢弃。用户可用 `audio.volume("master", 0, 0.05)` 淡出静音。[Chrome 的游戏自动播放说明](https://developer.chrome.com/blog/web-audio-autoplay/)
- `audio.add(id, buffer)` 接受已解码的自有 `AudioBuffer`。按 `样本帧数 × 声道数 × 4` 登记 PCM 字节。也可传入 `{ kind, seconds?, seed? }` 在预算通过后生成 48 kHz 单声道的风声 `wind`、浪声 `wave`、机械运转声 `motor` 或撞击声 `impact`。时长为 0.001 至 30 秒。默认撞击声 0.24 秒，其余 2 秒。独立的 `fillEffect(samples, sampleRate, kind, seed)` 可直接填充 `Float32Array`。内存统计仅含已登记的 PCM，浏览器内部节点和外部录制缓冲需另外估算。[Web Audio 的音频缓冲区与声道数据](https://www.w3.org/TR/webaudio-1.0/#dom-audiobuffer-getchanneldata)
- 同一段 PCM 可以重复使用，每次触发都会创建一次性音源。播放成功返回数字句柄，跳过返回 `undefined`。复音上限默认 24，范围 1 至 128。优先级为 0 至 255，默认 0。满载时先替换最低优先级中最早播放的声音，优先级低于所有现有声音的新请求会被丢弃。`audio.remove(id)` 会停止该片段的所有声音并释放预算。[一次性音源的播放与循环](https://www.w3.org/TR/webaudio-1.0/#dom-audiobuffersourcenode-start)
- 每个声源的 `volume`、分组和 `master` 的增益依次相乘，单项范围 0 至 1，可定义最多 32 个分组。叠加多个大音量效果时应为混音留出余量。`audio.volume("sea", 0.1, 0.5)` 用半秒过渡到目标增益。`audio.stop(id, 0.2)` 在 0.2 秒内淡出并停止。播放速度 `rate` 可设为 0.125 至 8。[Web Audio 参数的线性渐变](https://www.w3.org/TR/webaudio-1.0/#dom-audioparam-linearramptovalueattime)

## 连续变调

引擎声和风声可各启动一个循环，保留返回的数字句柄。用 `audio.modulate(id, { volume: 0.45, rate: 1.3 }, 0.06, audio.time(step))` 在 60 毫秒内改变音量与播放速率，音源保持运行。两个目标至少传一个，范围与 `play` 相同。改变速率也会改变音高，原始采样为每分钟 4000 转时可将 `rate` 设为当前转速除以 4000。按每个参数的起始时间排序，新的渐变会从上一段曲线当前值继续。一次性声音、已停止或正在淡出停止的循环、失效句柄均返回 `false`。诊断中的 `volume` 和 `rate` 是最后排入的目标值。

`audio.time(step)` 返回实时上下文的当前秒数，离线时返回固定步起点 `(tick - 1) × dt`。首步用 `audio.play("motor", { loop: true, at: audio.time(step) })`，后续将同一时基传给渐变、移动和停止操作。持续音源按需控制更新频率，避免长录像产生过密的自动化曲线。

## 空间与时序

```ts
audio.listener({ position: [0, 1, 0], forward: [0, 0, -1], up: [0, 1, 0] });
const source = audio.play("surf", {
  group: "sea",
  position: [3, 1, -5],
  refDistance: 1,
  maxDistance: 24,
  loop: true,
});
if (source !== undefined) audio.move(source, [4, 1, -6]);
```

二维声像 `pan` 范围为 -1（左）至 1（右），播放中可用 `audio.move(id, 0.6)` 移动。三维播放改用 `position`，采用等功率声像和线性距离衰减，从 `refDistance`（默认 1）开始，到 `maxDistance`（默认 100）变为静音。距离使用与玩法一致的单位。一个上下文共用一个监听者，`forward` 和 `up` 必须线性无关。[二维声像](https://www.w3.org/TR/webaudio-1.0/#dom-baseaudiocontext-createstereopanner)和[三维定位](https://www.w3.org/TR/webaudio-1.0/#dom-baseaudiocontext-createpanner)

实时声音以音频上下文的 `currentTime` 为准。暂停模拟时，已启动的循环仍可播放，宿主可按需淡出。对预排声音，`play` 的 `at` 和 `volume`、`move`、`listener`、`stop` 的最后一个时间参数均为上下文中的绝对秒数。按时间先后安排播放，同一分组的渐变也应按起始时间排序。

## 录制与离线验证

混音默认连接到 `context.destination`。本地宿主在解锁后可为同一上下文显式添加只含游戏混音的额外输出。下面的 `recordGameStream` 由宿主提供。分流点位于主音量之后，解除分流后应由宿主关闭自己创建的轨道。模块不请求麦克风或桌面权限。[媒体流输出节点](https://www.w3.org/TR/webaudio-1.0/#dom-audiocontext-createmediastreamdestination)

```ts
const context = audio.context;
if (context && "createMediaStreamDestination" in context) {
  const output = context.createMediaStreamDestination();
  const detach = audio.tap(output);
  try {
    await recordGameStream(output.stream);
  } finally {
    detach();
    for (const track of output.stream.getTracks()) track.stop();
  }
}
```

逐帧导出时用 `new OfflineAudioContext(2, Math.ceil(frames * 48000 / fps), 48000)` 创建离线上下文，再传给 `new Mixer({ context })`。离线模式不连接扬声器。按正常输入录像推进到目标步，步内声音会被排在 `(tick - 1) × dt` 秒。排好后调用一次 `await context.startRendering()` 取得双声道 `AudioBuffer`，再由宿主封装或导出。离线图按排入的声源数量占用节点，较长录制应留意内存。混音器只关闭自己创建的实时上下文。[离线渲染约定](https://www.w3.org/TR/webaudio-1.0/#dom-offlineaudiocontext-startrendering)

## 智能体

通过现有 `search`、`describe`、`invoke` 三个入口发现并调用操作。

| 操作                           | 权限  | 用途                                                                                                                                     |
| ------------------------------ | ----- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `audio.status`                 | read  | 查看锁定状态、声源句柄、替换或丢弃总数、分组目标增益及 PCM 字节。片段每页默认 16 条，最多 64 条，将 `nextOffset` 作为下一页的 `offset`。 |
| `audio.mix`                    | write | 设置分组或主音量与过渡秒数。                                                                                                             |
| `audio.play`                   | write | 播放已注册片段，返回是否播放及成功时的 `id`。                                                                                            |
| `audio.modulate`               | write | 按句柄设置循环的 `volume`、`rate` 和可选过渡时间 `seconds`。                                                                             |
| `audio.move`、`audio.listener` | write | 移动声源，或调整三维监听者的位置与方向。                                                                                                 |
| `audio.stop`                   | write | 按句柄停止，可设 `fadeOut` 秒数。                                                                                                        |

操作不接受外部地址、PCM 数据或录制输出，不解锁设备。这些直接混音操作不会进入玩法输入录像。需要可回放的音效时，应让玩法输入驱动 ECS 事件。

`pnpm check` 验证确定性、权限与类型。`pnpm test:browser` 用真实离线上下文采样检查声像、距离、衰减、分组、复音、步内事件与回收。`node --test packages/gameplay/audio/test/unlock.browser.mjs` 在 Chromium 中另测可信手势和输出分流。
