# 状态、标签与技能

`@crystal/abilities` 把角色当前状态、资源、冷却、已学技能和持续效果放在同一个 [ECS 世界](gameplay.md)。主入口只依赖 `@crystal/core`，没有帧回调或单独时钟。动画、物理与 Agent 都是可选接入。

## 先打出一套连击

下面的近身练习让双方始终处于攻击距离内。每次攻击窗口开启时尝试结算一次伤害。实际关卡可先查询距离、朝向或命中盒。

```ts
import { Game } from "@crystal/core";
import {
  abilities,
  abilityEvent,
  abilitySystem,
  applyEffect,
  changeState,
  hasTag,
  inState,
  loadout,
  type SkillRequest,
} from "@crystal/abilities";

export function duel() {
  const game = new Game<SkillRequest>({ hz: 60 });
  const { world } = game;
  const hero = world.create(),
    rival = world.create();
  const ready = { requires: ["live"], blockedBy: ["hurt"] };
  for (const id of [hero, rival]) {
    world.set(
      id,
      abilities,
      loadout({
        state: "live.ground.idle",
        tags: ["gear.sword"],
        resources: { hp: 100, stamina: 60 },
        limits: { hp: 100, stamina: 60 },
        skills: {
          slash: {
            ...ready,
            duration: 24,
            cost: { stamina: 10 },
            windows: [
              { tag: "hit.sword", start: 6, end: 9 },
              { tag: "combo.open", start: 12, end: 21 },
            ],
          },
          follow: {
            ...ready,
            duration: 22,
            cost: { stamina: 15 },
            requires: ["live", "gear.sword", "combo.open"],
            interrupts: ["slash"],
            windows: [{ tag: "hit.sword", start: 5, end: 8 }],
          },
          dodge: {
            ...ready,
            duration: 16,
            cooldown: 30,
            priority: 3,
            cost: { stamina: 12 },
            interrupts: ["slash", "follow"],
            windows: [{ tag: "guard.evade", start: 0, end: 8 }],
          },
          dash: {
            ...ready,
            duration: 12,
            cooldown: 24,
            cost: { stamina: 8 },
            grants: ["move.sprint"],
          },
        },
      }),
    );
  }
  game.use(abilitySystem());
  game.use({
    name: "melee",
    systems: [
      {
        phase: "late",
        run(step) {
          for (const { value: e } of step.events.read(abilityEvent)) {
            if (e.type !== "open" || e.tag !== "hit.sword") continue;
            const attacker = world.get(e.entity, abilities);
            const target = e.entity === hero ? rival : hero;
            const victim = world.get(target, abilities);
            if (!attacker || !hasTag(attacker, e.tag) || !victim || !inState(victim, "live"))
              continue;
            applyEffect(step, target, {
              id: "strike",
              duration: 10,
              delta: { hp: -20 },
              blockedBy: ["guard"],
              grants: ["hurt.stun"],
              cancelSlots: ["body"],
            });
            if (victim.resources.hp === 0) changeState(step, target, "down");
          }
        },
      },
    ],
  });
  return { game, hero, rival };
}
```

```ts
const { game, hero, rival } = duel();
game.send({ entity: hero, skill: "slash" });
await game.step(12);
game.send({ entity: hero, skill: "follow" });
await game.step(6);
console.log(game.world.get(rival, abilities)?.resources.hp); // 60
await game.dispose();
```

第 1 步发动 `slash`。第 7 步第一次命中，第 13 步连击窗口开启，后续招式接管动作槽，第 18 步第二次命中。要测试闪避，让对手在第 7 步结算前收到 `{ entity: rival, skill: "dodge" }`。窗口从第 0 个偏移开始，能挡住这一击。

## 读懂时间和冲突

所有时长和窗口偏移都用整数模拟步，区间均为左闭右开。第 `t` 步发动、持续 `d` 步的技能，在 `[t, t + d)` 有效。窗口 `{ start: a, end: b }` 作用于 `[t + a, t + b)`。冷却从发动当步起算，`cooldown: 6` 在 `t + 6` 可用，仍需通过动作槽检查。`cooldownLeft(owner, skill)` 返回当前剩余步数。

| 时机                | 结算                                                                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `input`             | 按组件顺序推进效果、清理已到期冷却、关闭或开启窗口、结束到期技能。直接调用效果、状态变更或取消时，会先把目标同步到本步。同一实体同一步只推进一次。                                     |
| `update`            | `abilitySystem()` 先收 `game.send` 送来的本步输入，再收此前系统的 `events.emit(skillRequest, { entity, skill })`。按实体 ID 升序，同一实体按 `priority` 降序，优先级相同保留提交顺序。 |
| 后续 `update`       | 用 `events.read(abilityEvent)` 启动动画、发出移动或物理命令。挂载顺序决定同一阶段的先后。                                                                                              |
| `physics` 和 `late` | 查询命中、结算伤害与受击中断。此时当步新开的闪避窗口已生效，刚关闭的窗口已失效。                                                                                                       |

请求只消费已到达的命令。若要在 `late` 的碰撞后发动新技能，可以写入游戏自己的 ECS 组件并在下一步 `input` 发出 `skillRequest`。步内事件在本步结束时丢弃。不要把系统派生的请求再次送到外部输入队列，以免录制时重复计入。

- `duration` 必须为正数。默认槽位 `body` 只能容纳一个技能。独立槽位可并行，例如 `slot: "arm"`。同一步已经启动的技能不会被随后同槽请求挤掉。`interrupts` 列出可以从下一步起主动替换的同槽技能 ID，按完整 ID 比较。
- `blockedBy` 命中任一标签即拒绝，`requires` 需要全部满足。通过全部条件和资源检查，才会一次扣除 `cost` 并设置冷却。替换时先关闭旧窗口并取消旧技能，再启动新技能。`cancelSkill(step, entity, "slash", "parried")` 可主动取消，不退费，也不抹掉冷却。
- `explain(owner, skill)` 在当前组件上做只读预检。成功返回 `undefined`。拒绝按顺序给出 `unknown`、`blocked`、`required`、`cooldown`、`busy` 或 `resource`。`detail` 指明阻挡标签、缺失标签、占槽技能或不足的资源，`remaining` 给出剩余冷却。实体没有对应组件时，系统给出 `missing`。
- `abilityEvent` 的 `start`、`finish`、`cancel`、`reject` 表示请求和动作结果，`open`、`close` 表示单个窗口的边界。一个技能内同名窗口不得重叠。若本步后面还有中断，命中结算前应像上例一样再查 `hasTag`。事件只描述已发生的事实。

## 状态、标签与持续效果

借鉴 [StateTree 的父子状态](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine)和[层级标签](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-tags-in-unreal-engine)，每个实体保留一条状态路径。`inState(owner, "live")` 匹配 `live.ground.idle`。`changeState(step, entity, "live.air.jump")` 先由深到浅发出 `exit`，再由浅到深发出 `enter`。共同父状态 `live` 保留。重复设置同一状态无事件。切换条件、并行行为与任务由普通游戏系统处理。

`hasTag` 同时查询当前状态、`owner.tags`、技能 `grants`、打开的窗口和持续效果，按完整的点分段匹配。`guard` 匹配 `guard.evade`，不会匹配 `guardian`。常驻标签可在游戏系统里用 `owner.tags.add` 或 `delete` 调整。多个来源授予同一标签时，最后一个来源移除后标签才会消失。技能激活条件只在申请时判断，已经启动的技能由时长、主动取消、槽位替换或受击决定何时结束。

`applyEffect(step, entity, effect)` 先检查 `blockedBy`，被挡时返回 `false` 并发出 `resist`，否则按 `cancelSlots` 中断对应动作、应用资源增减并发出 `apply` 或 `refresh`。效果 ID 在本实体内唯一。刷新会立即再应用一次 `delta`，并从当前步重新计时。`duration: 0` 表示瞬时变化，不能携带持续标签或周期。省略时持续到 `removeEffect(step, entity, id)`。`every: n` 从施加后的第 `n` 步开始重复 `delta`，发出 `pulse`，到期步只发 `expire`。手动移除发 `remove`。`adjust(owner, "stamina", 5)` 可以直接调整已声明的资源，返回限制在 0 至 `limits` 上限之间的新值。

这些规则参考了 Epic 的[技能提交与取消](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-abilities-in-unreal-engine)和[效果时长与周期](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine)。所有权和生命周期遵循 [Crystal 的 ECS 约定](adr/0002-ecs-gameplay.md)。同一个配置可以重复使用，每个实体应分别调用 `loadout`。移除组件或销毁实体会移除全部技能状态，系统没有后台定时器。卸载 `abilities` 插件会停止推进，重新开局请重建初始组件。

## 对齐动画与碰撞

参考 [Epic 动画通知](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-notifies-in-unreal-engine)的时间区间，技能判定直接使用模拟步。挂载顺序为 `abilitySystem`、处理 `start` 的桥接系统、[动画系统](animation.md)。用动作名查片段时，可以这样把播放首帧固定在技能启动当步。

```ts
import { control, type Player } from "@crystal/animation";

export function playStrike(p: Player, skill: string) {
  control(p, { action: "play", clip: skill, loop: false });
  control(p, { action: "seek", time: 0 });
}
```

`seek` 使本步停在片段起点并清空过渡，适合直接切换动作。若使用淡入、变速或动画切片，应由游戏显式调整窗口。60 Hz 下第 1 步发动，`[3, 7)` 覆盖第 4 至 7 步。把动画标记放在 `3 / 60` 与 `7 / 60` 秒，两者会分别在第 4 和第 8 步到达。见[动画标记对齐测试](../packages/gameplay/abilities/test/animation.test.ts)。

## 冲刺与赛车蓄能

为已有 [Jolt 角色和车辆](physics.md)各装一份技能组件。角色使用近身示例里的 `dash`，车辆使用下面的 `motor()`。在 `abilitySystem` 之后安装 `motion(hero, car)`。示例在开局施加周期充能，冲刺暂时沿世界 +Z 输入，车身质量为 1200 千克，加速冲量沿车身的局部 +Z 轴。

```ts
import type { Plugin } from "@crystal/core";
import { abilities, applyEffect, hasTag, loadout } from "@crystal/abilities";
import { force, pose } from "@crystal/physics";

export function motor() {
  return loadout({
    resources: { charge: 0 },
    limits: { charge: 20 },
    skills: {
      turbo: { duration: 30, cost: { charge: 20 }, grants: ["engine.boost"] },
    },
  });
}

export function motion<Input>(hero: number, car: number): Plugin<Input> {
  return {
    name: "motion",
    systems: [
      {
        phase: "update",
        run(step) {
          if (step.tick === 1) {
            applyEffect(step, car, { id: "generator", every: 10, delta: { charge: 5 } });
          }
          const actor = step.world.get(hero, abilities);
          if (actor && hasTag(actor, "move.sprint")) {
            step.events.emit(force, { type: "walk", id: hero, x: 0, z: 1, pace: 2 });
          }
          const engine = step.world.get(car, abilities);
          const body = step.world.get(car, pose);
          if (!body || !engine || !hasTag(engine, "engine.boost")) return;
          const [x, y, z, w] = body.rotation;
          const j = 1200 * 10 * step.dt;
          step.events.emit(force, {
            type: "impulse",
            id: car,
            impulse: [
              2 * j * (x * z + w * y),
              2 * j * (y * z - w * x),
              j * (1 - 2 * (x * x + y * y)),
            ],
          });
        },
      },
    ],
  };
}
```

`world.set(car, abilities, motor())` 后，沿用 `game.send({ entity: car, skill: "turbo" })`。第一次充能在第 1 步到账，第 31 步就可消耗 20 点。处在半空时也会沿车头加速，如需限制可再查询 `vehicleState.grounded`。参阅[一名角色与两台车的实测](../packages/gameplay/abilities/test/motion.test.ts)。

## Agent 输入与回放

`@crystal/abilities/agent` 要求宿主已安装 `@crystal/agent`。若游戏输入还包括移动等其他操作，在原有技能插件上指定命令映射和权限。以下函数只安装一次技能系统，把 Agent 写入限制在本地玩家。

```ts
import type { Engine } from "@crystal/engine";
import { abilitySystem, type SkillRequest } from "@crystal/abilities";
import { abilityOperations } from "@crystal/abilities/agent";

type Input = { type: "skill"; command: SkillRequest } | { type: "move"; x: number; z: number };

export function installAbilities(engine: Engine<Input>, player: number) {
  engine.use({
    ...abilitySystem<Input>((input) => (input.type === "skill" ? input.command : undefined)),
    operations: abilityOperations(
      { world: engine.world, send: (command) => engine.send({ type: "skill", command }) },
      (entity) => entity === player,
    ),
  });
}
```

| 操作              | 授权  | 参数和结果                                                                                                        |
| ----------------- | ----- | ----------------------------------------------------------------------------------------------------------------- |
| `ability.state`   | read  | `{ entities: [id] }` 查看当前标签、状态、资源、技能名、占槽、窗口剩余步数、效果、冷却和最近一次拒绝的步号与原因。 |
| `ability.explain` | debug | `{ entity, skill }` 读取当前规则和首个阻塞条件，不改变状态。下一步到期或新输入可能改变结果。                      |
| `ability.use`     | write | `{ entity, skill }` 仅将已授予且宿主允许的技能送入游戏。`queued` 表示已入队，是否发动以模拟步结算为准。           |

省略 `allow` 回调会允许请求任意已挂载实体的现有技能。读与调试权限单独授予。角色被销毁后，尚未结算的请求会产生 `missing`。同一初始场景、插件顺序、步频和技能配置下，键盘和 Agent 请求遵循同一条[录制与回放](gameplay.md#回放)路径。见[权限与事件重放](../packages/gameplay/abilities/test/agent.test.ts)、[状态切换](../packages/gameplay/abilities/test/state.test.ts)、[互斥与连段](../packages/gameplay/abilities/test/skills.test.ts)和[同一步受击测试](../packages/gameplay/abilities/test/effects.test.ts)。
