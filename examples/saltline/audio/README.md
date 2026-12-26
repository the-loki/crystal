# 风切海岸的声音

`createRaceAudio` 读取同一 ECS 世界的车辆、驾驶输入和比赛事件。所有声音由代码合成，不需要下载或解码音频文件。初始化登记 20 段 PCM，约 7.43 MiB，合成前为 PCM 和临时样本申请 9 MiB 的 RAM 预算。卸载模块会释放 PCM、音轨和按钮监听器。

```ts
import { createRaceAudio } from "./audio/index.ts";

const audio = createRaceAudio(engine);
engine.use(audio); // 在 physicsSystem 和 driving 之后注册

// 在展示与 HUD 的绘制函数里传入游戏实际暂停状态。
audio.paused(paused);
audio.visible(
  session.hud && (paused || session.phase === "showcase" || session.phase === "finish"),
);
```

点击右上角按钮或按 V 开启声音。驾驶中按钮隐藏，仍可用 V 静音或恢复。暂停时保留和声与海浪，车辆、路面和节拍在 150 毫秒内淡出。若要在运行中单独卸载声音，可调用 `await engine.unuse("saltline.audio")`。

## 听感与调试

- `engine` 使用两组八缸四冲程排气脉冲做等功率交接。起跑倒数时，踏板控制空挡轰油。进入比赛后，Jolt 转速控制音高，动力指令和增压控制强度。换挡时短暂切断动力声。侧滑角、轮面线速度和手刹共同影响滑胎声，车辆腾空时停止轮胎接地声。
- `rivals` 为四台对手单独计算车道声像、距离衰减和相对速度产生的多普勒变化。弯道使用沿赛道的进度差近似距离。
- `coast` 包含桥面与道路滚动声、受尾流影响的风声，以及随海拔和速度变化的海浪。
- `music` 为原创 120 BPM 八小节立体声配乐和两小节鼓组。`fx` 包含起跑、换挡、收油、超车、碰撞、增压、连续过门、分段、救援和终点提示。
- 通过 `audio.status` 查询声部与内存，用 `audio.mix` 调整分组音量。例如 `await window.crystal.invoke("audio.mix", { group: "music", volume: 0, seconds: 0.25 })`。单个循环的目标值会随下一次车辆遥测变化而更新。

## 录像与验证

沿用示例录像脚本的 `window.crystalOfflineMix`。离线混音按固定步起点调度事件，约每秒更新 30 次连续音轨的目标值，使用音频参数插值。逐帧录制时的暂停标志不影响音频。相同输入、物理步与录制起点可重建配乐和声效，实时解锁时刻与单独调音操作不写入游戏录像。

在仓库根目录执行以下两项测试。第二项使用 Chromium、真实 Jolt 和 48 kHz 离线双声道渲染，检查 50 秒整圈的削波、丢音、声道差异、内存回收和实时快捷键。

```sh
node --conditions=crystal --test 'examples/saltline/audio/test/*.test.ts'
node --test examples/saltline/audio/test/audio.browser.mjs
```
