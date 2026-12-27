# 《日冕荒原》的环境声

勘测和自由飞行用飞行器的位置与速度，听觉朝向跟随玩家转头。全域巡览改用镜头位置、朝向、上方向和路径速度。暂停伴行镜头时，列车仍在运动，听者会随车移动。巡览期间关闭机坪发动机、任务提示和原有配乐，保留沿途环境声及雷暴。

| 操作                   | 效果                                                                         |
| ---------------------- | ---------------------------------------------------------------------------- |
| 按 `V` 或点击音效开关  | 解锁或挂起实时音频。首次访问默认静音，agent 无法替玩家解除浏览器限制。       |
| 使用 `?audio=off` 启动 | 跳过混音器、控件、采样合成和声音系统。此时仅提供 `survey.sound` 的禁用状态。 |
| `survey.sound`         | 检查最近一次更新的听者、已选择的循环声源、素材数量和常驻字节数。             |
| `audio.status`         | 查看已注册片段、全部活跃声部、分组和被抢占或拒绝的播放次数。                 |
| `audio.mix`            | 调节 `field` 分组，包括环境、天气和场站声。飞行器发动机单独使用 `engine`。   |

自动录制沿用宿主的 `OfflineAudioContext`。有声录制请保留默认启动参数。运行中的控制台可按下列步骤检查伴行镜头。需先由玩家解锁实时音频，或使用离线录制上下文。

```js
const invoke = (id, input = {}) => window.crystal.invoke(id, input);
await invoke("game.pause");
await invoke("survey.input", {
  action: { type: "view", id: "freight", progress: 0.5, playing: false },
});
await invoke("game.step", { count: 16 });
const field = await invoke("survey.sound");
const mixer = await invoke("audio.status");
```

## 声源与混音

- 列车的轮轨接触点沿铁路里程连续移动，转向架撞击间隔取自列车尺寸。停车后轮轨声消失，牵引机和装卸机构按工况发声。
- 泄洪城的闸门、船坞机械、拱街的遮蔽和两侧摊位分别定位。峡谷落水分为冲击和雾滴，浅滩加入拍岸、气泡与滴落。湿地的芦苇、棕榈、水鸟及夜虫随阵风和当地明暗变化。
- 声源距离、左右方位和径向相对速度决定音量、声像和播放速率。高速掠过时压缩频移，靠近宽声源时平滑左右移动。五类中低频素材经半带滤波后使用 12 kHz 双声道早期反射，其余新增素材使用 24 kHz 单声道。
- 模拟时钟决定触发时刻，独立随机流决定强弱和位置偏移。每 3 个固定步刷新一次空间参数，切入或退出巡览会立即刷新。`listener.time` 是采样时刻的模拟秒数，`layers` 给出平滑过渡前的目标参数，实际播放状态可用 `audio.status` 核对。

## 资源

首次开启声音后按需生成场景素材，每次刷新至多新增一条循环采样。独立环境声同时选择至多 4 条循环，每次刷新最多触发 2 条短音效。场景切换时旧声部淡出，混音器统一限制为 24 个声部。采样合成工作区预留 1 MiB，19 种新增片段全部驻留共 3,894,400 字节。混音器接管已注册的缓冲区，插件释放时统一归还。预算不足时保留已注册的声音，延迟 120 个模拟步再尝试申请。`survey.sound.bytes` 只计算新增素材，原有飞行声与音乐计入 `audio.status.bytes`。

## 检查

从仓库根目录执行以下命令。浏览器测试使用独立临时目录，检查实时开关、离线回放、声部预算和两次渲染的逐采样误差。六站回放另验日食动态范围与雷暴。

```sh
node --conditions=crystal --test 'examples/heliograph/audio/test/*.test.ts'
node examples/heliograph/audio/test/field.browser.mjs
node examples/heliograph/audio/test/mix.browser.mjs
```
