# 雨幕遗庭的输入

把输入模块注册到引擎，和 HUD 共用一个可变菜单对象。

```ts
import { controls, wardCommand, type WardInput } from "./controls/index.ts";
import type { HudState } from "./hud/index.ts";

const menu: Pick<HudState, "paused" | "touch" | "phase" | "stick"> = {
  paused: false,
  touch: navigator.maxTouchPoints > 0,
  phase: "title",
};
engine.use(controls(engine, canvas, hud, menu));
```

引擎的输入类型用 `WardInput`。绘制 HUD 前将当前游戏阶段写入 `menu.phase`，把 `menu` 合入 HUD 状态。插件更新 `paused`、`touch` 和 `stick`。阶段可选，未传入时手柄 A 按跳跃处理。暂停由本地菜单切换，恢复时需先松开仍按住的键或将摇杆回中。

| 动作                   | 键鼠                    | 标准手柄                       |
| ---------------------- | ----------------------- | ------------------------------ |
| 移动、转视角           | WASD 或方向键、左键拖动 | 左、右摇杆                     |
| 攻击、格挡             | 左键或 J、右键或 K      | X 或 RT、LB 或 LT              |
| 跳跃、闪避             | 空格、Shift             | A、B                           |
| 锁定、爆发、治疗       | Q 或中键、E、F          | RB 或 R3、Y、方向键上          |
| 开始、暂停、重试、界面 | Enter、Esc、R、H        | 方向键右、Menu、View、方向键下 |

手柄 A 还可以确认标题、失败、通关和暂停页。触屏可同时用左下摇杆、空白处滑动和技能按钮。失焦、触摸取消或丢失捕获会释放相应动作。

左键在 0.1 秒的模拟时间内移动 4 个 CSS 像素即转为拖动。轻点在抬起时提交按下和松开，长按通过两次独立的输入保持和释放。玩法系统逐条消费 `inputs`，在按下沿发起动作，最后的 `down` 值控制持续行为。短按的两条输入可能在同一步内。

`move` 的 `left`、`forward` 分别以向左、向前为正，各自限制在 −1 到 1。`look` 的 `yaw`、`pitch` 传增量弧度，范围为 −π 到 π。向右拖动时偏航为负，向上拖动时俯仰为正。Agent 操作可使用 `schema.object({ command: wardCommand })` 校验参数，再调用 `engine.send(command)`。录制与回放可直接使用 `replayOperations(engine, { scene: "veilward/v1", input: wardCommand })`。

在仓库根目录运行两组测试。浏览器用真实 WebGPU HUD、Chromium 多点触控模拟和标准手柄采样数据。

```sh
node --conditions=crystal --test 'examples/veilward/controls/test/*.test.ts'
node --test examples/veilward/controls/test/controls.browser.mjs
```
