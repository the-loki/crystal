# 雨幕遗庭的界面

让同一世界的玩法状态驱动 HUD。在场景完成色调映射和时域抗锯齿后，向最终颜色附件调用一次 `draw`，使用画布真实的像素尺寸。时轮、题署、动作和锁定符号来自本地矢量路径。字体图集负责正文，生命与体力槽在 WebGPU 片元阶段绘制。

```ts
import type { Frame } from "@crystal/engine";
import { createWardHud, type HudState } from "./hud/index.ts";

const hud = createWardHud(engine.surface.device, engine.surface.format, engine.resources);

function draw({ encoder, view, width, height }: Frame, state: HudState) {
  return hud.draw(encoder, view, width, height, state);
}

// 游戏模块卸载时调用 hud.destroy()。
```

## 显示数据

- `time` 与 `elapsed` 以秒为单位。前者驱动时轮和高光，后者用于成绩。生命、体力、能量、受击与招架反馈、消息权重都在 0 到 1 之间。
- `action` 从技能状态读取。按钮点亮表示动作正在执行，菱形显示 `stroke` 对应的斩击段数，边线随 `progress` 消退。`window` 根据 `perfect` 与 `evading` 标签点亮双星。弹反还要求正面朝向对手，无法弹反落雷。
- `danger` 提示画外威胁。方向以镜头正前方为零，顺时针旋转，随出招进度或飞弹接近而变亮。近战按攻击范围判断，飞弹沿当前弹道预测未来 0.81 秒是否经过骑士当前的位置。转身面对来袭方向后提示消失。地面落雷沿用法阵预警。
- `comboRemaining` 是相邻两次命中之间的剩余时间比例。计时环在不足 22% 时变红。
- `targets` 给出屏幕左上为原点、向右向下为正的头顶物理像素坐标。宿主剔除摄像机后方目标。锁定敌人的血条带有青色指针，队列中的其余血条按可选的距离 `range` 从近到远分配空间。即将重叠的血条会淡出。`hit` 从 1 回落到 0，控制伤害亮点。首领还会单独显示生命和阶段。
- `flash` 驱动 `message` 的透明度。每条消息最多显示 38 个码点。紧凑布局只显示斜杠后的任务目标。宽屏上的弹反与资源提示固定在状态条下方。战斗右上显示地名、击败数与经过时间。左上的金色时轮对应爆发能量。
- 倒地镜头隐藏其他战斗单位，显示针对最后一击的应对提示。可以从 `ward.state.message` 读到这条提示。重试后提示随检查点重置。
- 结算的 `salute.age` 是从举剑镜头开始计算的秒数，供时轮与战绩依次显现。`salute.parries` 是本次旅程的成功弹反数。横屏将战绩与重新开始按钮放在人物左侧。竖屏将战绩提到上方，按钮放在脚下。
- `wardRank(elapsed, deaths, best)` 以秒数加每次死亡 16 秒，再减最佳连击每击 0.8 秒，最多抵 20 击。零死亡、连击至少 8 且换算后不超过 70 秒评为 S。余下 102 秒内为 A，142 秒内为 B，再往后为 C。

## 操作

`hud.hit(x, y)` 返回最近一次绘制的 `HudAction` 或 `undefined`，单位与目标坐标相同。按下时用指针 ID 记住动作，释放、取消或失焦时清理。触摸左下区对应 `move`，药瓶按钮优先。把按下锚点和当前相对偏移送入 `state.stick = { x, y, dx, dy }`。宿主可用以下方法限制向量长度。右半屏落在按钮以外的拖动用于转动视角。

```ts
const span = Math.max(hud.stickRadius, Math.hypot(dx, dy));
const right = dx / span;
const forward = -dy / span;
```

`hud.stickRadius` 是当前绘制半径，触摸模式也可在绘制前调用 `stickRadius(width,height)`。暂停页提供继续、重试、重新开始和隐藏界面。触屏隐藏时保留暂停按钮，便于恢复。菜单手势仅返回动作名，由宿主送进已有的输入路径。

在仓库根目录运行回归检查。

```sh
node --conditions=crystal --test 'examples/veilward/hud/test/*.test.ts'
node --test examples/veilward/hud/test/hud.browser.mjs
```
