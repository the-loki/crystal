# 把设备输入映射为游戏动作

`@crystal/input` 只负责把键鼠、触屏和手柄转换成动作。宿主通过 `game.send` 或 `engine.send` 提交可序列化输入。按住蓄力、移动距离、菜单状态等玩法数据保存在 ECS 组件里。模块不创建定时器、动画循环或事件总线。

## 用两个键控制同一动作

```ts
import { component, Game } from "@crystal/core";
import { InputMap } from "@crystal/input";

type Input = { key: "dash"; down: boolean };
const game = new Game<Input>({ hz: 60 });
const runner = component<{ pressed: boolean; distance: number }>("runner");
game.world.set(game.world.create(), runner, { pressed: false, distance: 0 });
game.use({
  name: "run",
  systems: [
    {
      phase: "input",
      run({ inputs, world }) {
        const body = world.singleton(runner);
        for (const input of inputs) body.pressed = input.down;
        if (body.pressed) body.distance += 2;
      },
    },
  ],
});

const map = new InputMap<"dash">(({ action, down }) => game.send({ key: action, down }));
map.add({
  name: "play",
  bindings: [
    { control: "key:Space", action: "dash" },
    { control: "key:KeyD", action: "dash" },
    { control: "mouse:0", action: "dash" },
    { control: "zone:touch", action: "dash" },
    { control: "button:0", action: "dash" },
  ],
});

const finish = game.record();
map.press("key:Space");
map.press("key:KeyD");
await game.step(5);
map.release("key:Space");
await game.step(7);
map.release("key:KeyD");
await game.step();
console.log(game.world.singleton(runner)); // { pressed: false, distance: 24 }
console.log(finish().events.map(({ tick }) => tick)); // [1, 13]
await game.dispose();
```

同一动作取所有活跃来源的最大强度，强度改变才提交一次 `{ action, value, down }`。数值范围是 0 到 1，0 表示释放。重复按下不会重置起始步。手动模拟多指时可传不同来源名，例如 `map.press("zone:touch", "finger-1")`，松开时调用 `map.release("finger-1")`。最后一个来源离开才释放动作。

## 绑定浏览器

在活动游戏中创建好映射后调用 `bindInput`。需要手柄或定长按住触发时，在游戏已有的模拟步末尾采样。键盘和指针事件即时排队，模拟步内产生的输入在下一步消费。

```ts
import { bindInput } from "@crystal/input";

const devices = bindInput(canvas, map);
engine.use({
  name: "devices",
  systems: [{ phase: "late", run: ({ tick }) => devices.sample(tick) }],
  dispose: () => devices.dispose(false),
});
```

- 按 `KeyboardEvent.code` 绑定物理键。重复键、输入法组合、表单、链接、可编辑区域和 Ctrl、Alt、Meta 组合键会跳过。普通鼠标按键映射到 `mouse:0`、`mouse:1` 等。触屏和笔默认使用 `zone:touch`。
- 可以传第三个参数 `{ pointer: event => event.clientX < innerWidth / 2 ? "zone:left" : "zone:right" }`，再给两个区分别绑定动作。返回 `undefined` 表示忽略。命中区在按下时确定，移动不会改变动作。画布上使用 `touch-action: none` 可避免浏览器滚动手势抢占控制。[指针捕获](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events#capturing_the_pointer)让指针离开画布后仍能收到释放。取消和丢失捕获同样释放该指针。`gesture` 回调可在映射到动作的键盘和指针按下时启用音效。
- [标准手柄布局](https://www.w3.org/TR/gamepad/#standard-gamepad-layout)下，`button:0` 是主按键，`button:4` 和 `button:5` 是左右肩键。轴以方向拆开，如左摇杆的 `axis:0-` 和 `axis:0+`。按每条轴分别处理，死区默认 0.2。可用 `new InputMap(emit, { deadZone: 0.15 })` 调整。超出死区的绝对值线性映射到 0 至 1。仅需开关时可给绑定加 `threshold: 0.5`，使用缩放后的阈值。
- `devices.sample(tick)` 读取 [getGamepads()](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/getGamepads)，跳过空槽，断开的设备会释放全部来源。若权限策略禁用手柄，键鼠仍可使用。非标准手柄的轴和按钮编号可能不同。在测试或自定义宿主里可直接调用 `map.sample(tick, pads)`，传空数组表示所有手柄已断开。省略数组只更新时间戳。
- 给绑定加 `holdTicks: 36` 可在按住经过 36 个固定步后触发一次。达到阈值前松开不触发。传入单调不减的模拟步序号，跨越阈值以后在首次采样时触发。
- 窗口失焦、隐藏或离开页面会执行 `map.cancel()`，释放动作。仍被按住的手柄控件要先恢复中立。单独卸载设备时用 `devices.dispose()` 解除监听并排队释放。整个引擎关闭、不再接受输入时，用 `devices.dispose(false)` 静默解绑。取消表示松开，蓄力松开发射的游戏若要中断发射，应在玩法中另定义取消动作。

## 切换上下文和改键

```ts
map.add({ name: "menu", priority: 10, exclusive: true, bindings: [] });
map.rebind("play", "key:KeyD", "key:KeyF");
map.enable("menu", false);
map.remove("menu");
```

优先级高的上下文先匹配，同级后加入者优先。普通上下文只接管自己绑定的控件，`exclusive` 还会阻断未匹配的低优先级绑定。切换、移除上下文或改键时，失效的旧绑定立即释放。必须松开并再次按下才采用新映射。同一上下文不能重复占用一个控件，改键冲突会保留原绑定。

## Agent 和回放

通过现有的 [inputCommand](agent.md#选择可查看的组件和可提交的输入) 注册授权的语义操作。例如把参数 `{ down: true }` 校验后转换为 `{ key: "dash", down: true }`。Agent 与玩家都走 `send`。菜单能否执行动作仍由玩法系统判断。设备之间的按住状态在映射器中合并，直接提交的 Agent 操作按正常队列顺序生效。

录制只保留动作和消费步号。回放时新建相同配置和插件顺序的游戏，停用现场设备采样，执行 `await replay.replay(tape)`。需要保留设备插件名时给采样系统加回放开关。[动作回放测试](../packages/gameplay/input/test/tape.test.ts)逐项对比键盘、手柄采样、触屏区域和授权操作的录制结果。[宵祭](../examples/pinball/controls.ts)展示了双指、摇杆、长按重开和结算上下文。
