# 宵祭 · YOI MATSURI

用三颗钢珠拿到 **5,000 分**。按住空格蓄力，松开让钢珠沿右侧弯道上台。弹簧约 0.8 秒蓄满，轻点也能出球。钢珠滚向拨板时再出手，可以把它送回上方的祭鼓区。

| 动作       | 键盘              | 触摸或鼠标                                         |
| ---------- | ----------------- | -------------------------------------------------- |
| 蓄力、发射 | 按住并松开空格    | 按住发射键或待发球时按住台面，松开发射             |
| 左右拨板   | A、D 或左右方向键 | 按住对应拨板键，也可点按游戏中的左右半屏。支持双指 |
| 重新开始   | R                 | 按重开键。结算时可轻触画面再来一局                 |

标准手柄可用底部主按键蓄力和发射，左右肩键控制拨板，也可拨动左摇杆控制单侧拨板。对局中长按 Start 约 0.3 秒重开，结算时按主按键或 Start 即可。部分浏览器需要先操作一次手柄才能识别。网页音效在键盘或触摸、鼠标操作后启用。

穿过鸟居下的光圈得 100 分，击中祭鼓得 150 分，点亮三面祭鼓额外奖励 900 分并复位鼓灯。灯笼和三角弹射器分别值 75 和 50 分。换球保留积分和鼓灯进度。

## 运行与验证

在仓库根目录执行 `pnpm dev`，用支持 WebGPU 的浏览器打开 [宵祭](http://127.0.0.1:4173/pinball/)。统一构建脚本把 `main.js`、`physics-worker.js`、`jolt-physics.wasm-compat.js` 和 Jolt 许可复制到同一目录。使用本地服务器或 HTTPS。插画、漆面图案、海报与数字由代码生成，文字使用系统字体。短音效在首次交互后合成，无外部资源请求。

```sh
node --conditions=crystal --test 'examples/pinball/test/*.test.ts'
pnpm test:examples pinball
```

Node 用真实 Jolt 验证发射、独立拨板、短按、过关和三球用尽。浏览器回归在 Chromium 的 WebGPU 设备上走同源物理 Worker，覆盖键鼠、Agent、竖屏双指、失焦、触摸取消和注入的手柄样本。可通过 `CHROMIUM_PATH` 选择本地 Chromium。

## 模拟与绘制

- `table.ts` 让刚体 ID 与 ECS 实体一致。钢珠开启连续碰撞，约束在 XY 平面。运动学胶囊绕支点转动。弹簧蓄力映射成发射初速度，装饰弹簧随蓄力缩短。
- `controls.ts` 使用[输入映射](../../docs/input.md)合并物理按键和指针。手柄在固定步末尾采样，动作与 Agent 提交的 `{ key, down }` 进入同一输入队列。
- `game.ts` 用 120 Hz 固定步推进。输入改变组件，更新阶段通过 `force` 提交命令，`physicsSystem` 等待 Jolt 更新 `pose`。末阶段读取 `collision` 的接触开始事件，记分并产生灯光、音效和粒子。鼓和弹射器的额外冲量在下一步提交。
- `scene.ts` 与 `cabinet.ts` 通过几何合并和实例绘制复用静态部件。离屏绘制的原创彩绘作为自定义 WebGPU 材质采样。粒子、数字和触摸按键与机台共享一帧。`hud.ts` 和 `layout.ts` 管理文字图集、精灵和命中区域。

## Agent 操作

打开 [暂停的弹珠台](http://127.0.0.1:4173/pinball/?paused)，在开发者控制台逐步操作。示例页为本地调试开放了读、写和诊断权限。

```js
const act = (key, down) => window.crystal.invoke("pinball.input", { key, down });
const step = (count) => window.crystal.invoke("game.step", { count });
await act("launch", true);
await step(24);
await act("launch", false);
await step(138);
const result = await window.crystal.invoke("pinball.state", {});
console.log(result);
await window.crystal.invoke("game.resume", {});
```

动作名为 `launch`、`left`、`right` 和 `restart`。状态包含局面、分数、目标、球数、钢珠位置、拨板抬起比例、亮鼓数和蓄力进度。不同 Jolt 构建或线程设置的轨迹可能有差异。
