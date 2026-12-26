# 潮光 Tidelight

带小海獭潜入珊瑚浅湾、月影回廊和星河深渊。依次收集 5、6、7 枚星贝，尽快点亮三片海域。

从仓库根目录构建并启动本地示例服务。

```sh
pnpm install
node scripts/examples.mjs
node scripts/server.mjs
```

用支持 WebGPU 的浏览器打开 [潮光](http://127.0.0.1:4173/tidelight/)。需要停在第一帧调试时，打开 [暂停时钟的场景](http://127.0.0.1:4173/tidelight/?paused)。

| 动作       | 键盘          | 鼠标或触控                                 |
| ---------- | ------------- | ------------------------------------------ |
| 游动       | 方向键或 WASD | 点按目的地或拖动                           |
| 冲刺       | 空格          | 点右下角的冲刺按钮，可同时用另一根手指导航 |
| 暂停或继续 | P 或 Escape   | 右上角暂停，画面中央继续                   |
| 回到第一关 | R             | 右上角回转箭头或结算时再次出发             |
| 音效开关   | V             | 点扬声器，开启后可调节音量                 |

首次进入时静音。水流、冲刺的尾浪、蜇伤声和拾贝时的气泡都由[程序生成](sounds.ts)。佩戴耳机时，气泡的声像会随星贝在海域中的位置移动。按 Escape 可收起音量条。

Tab 在按钮之间移动焦点，Enter 激活按钮。游动结束后冲刺会沿最后的朝向前进。冲刺提供 0.4 秒保护，外圈亮满后可再次使用。碰到海蜇会损失一颗心，进入下一片海域时补回一颗心，最多三颗。暂停时间不计入成绩。

## 让智能体收集第一枚星贝

在页面的开发者控制台中运行以下代码。先搜索场景能力，查看目标坐标契约，再依次提交输入和推进模拟。

```js
const agent = window.crystal;
console.log(agent.search({ query: "tide." }));
console.log(agent.describe("tide.aim"));

async function invoke(id, args = {}) {
  const result = await agent.invoke(id, args);
  if (!result.ok) throw Error(JSON.stringify(result.error));
  return result.value;
}

await invoke("game.pause");
await invoke("tide.restart");
await invoke("game.step");
const { shells } = await invoke("tide.status");
await invoke("tide.aim", shells[0]);
await invoke("game.step", { count: 80 });
console.log(await invoke("tide.status"));
await invoke("game.resume");
```

`tide.status` 返回关卡、生命值、目标、海蜇、玩家速度及剩余保护时间。每个输入在下一步生效。`tide.aim` 使用固定的 1080 × 600 世界坐标，`tide.swim` 接受两个 −1 至 1 的方向分量。传入两个零可松开方向键。`tide.dash`、`tide.pause` 和 `tide.restart` 接受空对象。竖屏只改变显示和手势的映射。

`game.pause` 停止引擎时钟，便于用 `game.step` 逐步调试。`tide.pause` 切换游戏内的暂停界面，仍可接收按键和触控。

## 代码和验证

- [play.ts](play.ts) 在 ECS 中保存海獭、海域、海蜇、星贝和粒子。输入、运动、碰撞和步内事件共用引擎的 60 Hz 时间步。
- [render.ts](render.ts) 用 SpriteBatch 和 WGSL 画水面、礁石、动画精灵和界面。离屏画布仅用于生成原创纹理和文字。画面由 WebGPU 呈现。
- [hud.ts](hud.ts) 用 UI 布局计算命中区域和焦点顺序。[view.ts](view.ts) 负责横竖屏投影和点击坐标反算。
- 从仓库根目录执行 `node --conditions=crystal --test 'examples/tidelight/test/*.test.ts'`，可验证通关回放、失败重开、输入和布局。
- `pnpm test:examples tidelight` 在 Chromium 中验证键盘、鼠标、操作目录和 WebGPU 像素回读，再用 390 × 844 的竖屏视口连续两次收齐 18 枚星贝，检查结算、触摸重开与两局后的内存和显存占用。

[浏览器测试](test/browser.mjs) 中的 `reefRoute` 记录了 23 次触摸。每行依次是横纵坐标（CSS 像素）、下一次操作前推进的步数，以及可选的双指冲刺标记。复现时先用一根手指点最近的星贝，距离较远且冲刺可用时，用另一根手指同时点右下角的冲刺键。首个目标在 (282, 286)，第二指落在 (335, 790)。松手后推进 18 步，第一枚星贝入袋，保护仍在生效。
