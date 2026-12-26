# 雨幕遗庭 · 灵械剑士

```ts
import { createHero, heroSockets, heroSurfaceWGSL } from "./hero/index.ts";

const view = new SceneView(device, format, {
  memory: engine.resources,
  surfaceWGSL: [worldSurfaceWGSL, heroSurfaceWGSL].join("\n"),
});
const hero = createHero(view.renderer, engine.resources);

// 动作来自同一份游戏状态，位置为脚底中心，角度为弧度。
const input = { position, yaw, time, speed, distance, action, phase, weight };
const contacts = heroSockets(input); // 无设备也可取样
const sockets = hero.update(input); // 渲染前更新一次
view.render(encoder, target, { ...scene, batches: [...scene.batches, ...hero.batches] });
```

`position`、`yaw`、`time` 必填。世界 +Y 向上，零角面朝 +Z，+X 是角色左侧。1 单位为 1 米，时间为游戏秒数。胶囊体移动、跳起高度和转向都由宿主控制。握柄 `grip`、剑尖 `tip`、胸部 `chest`、能量核心 `core` 和左、右鞋底 `feet` 均在世界空间。

- 省略动作时按 `speed` 混合走跑与待机。步态读取累计行程 `distance`，省略时按匀速估算。明确指定 `walk`、`run` 时也可传入已累积的步态周期 `phase`，每整圈左右脚各迈一步，参考步幅分别为 1.36 和 3.02 米。
- 一次性动作传入 0 到 1 的 `phase`。支持 `jump`、`land`、`dodge`、`attack1`、`attack2`、`attack3`、`hit`、`down` 和 `victory`。三段进攻的主挥击约在 0.55，前后挂点相接。可用 0.43 到 0.68 作为命中窗口，再用前后两步的握柄和剑尖计算扫掠范围。
- `down` 用 63 步完成后仰、转腰与着地。腰带和剑鞘会在落地前翻转，剑尖与石面保留约 3 厘米的间隙。宿主在停止战斗时继续更新姿态高度，使空中倒地也能回到地面。
- `victory` 用 114 步完成举剑。动作开始后，剑上的碧光由剑锷走向剑尖。宿主可用 `tip` 控制局部光源的位置。重新开始或切换动作时，剑的发光进度自动清零。
- `guard` 连续循环举剑格挡，省略 `phase` 时每 1.5 秒呼吸一轮。入势时将 `weight` 从 0 提至 1，约 0.73 有一次挑剑。成功反击传入 `parry`，按 34 步归一化，前 14 步完成格开与前刺，收势时回到格挡。
- `burst` 用 72 步蓄势、腾空旋斩并落地，0.51 为主斩。模型已包含腾空与旋身，宿主继续传入地面锚点和初始朝向。`heal` 用 62 步左臂护胸，0.58 为恢复时刻。技能判定与效果由宿主触发。
- `weight` 取 0 到 1，默认 1。淡入和淡出时与当前移动姿态混合，提供 `previous: { action, phase }` 时改为从指定姿态过渡。对跨帧的连续攻击按游戏固定步取样，回放无需保存关节缓存。

程序生成的静态部件按关节合并，单一 PBR 材质使用 400 号变体，保留 400–499 的分支。表面片段把顶点第四通道解释为材质类型，包含金石、皮革、织物与发光琉璃。金线在披风上织出时轮与双翼。折痕迎光时可以透出暖色，远处纹样根据像素覆盖范围平滑淡出。披风和两条飘带使用同一张动态图网格，按重力方向、风与动作进度逐段求解。模型不做布料碰撞或地形探测，极端姿态下局部交叠仍有可能。每个渲染帧同一姿态只需更新一次，再由不同视图共享。

`hero.stats` 报告三角形、批次、网格字节和动态顶点 CPU 字节。主视图的渲染器负责显存预算，可选第二参数记录披风数组。先 `hero.destroy()`，再销毁视图。独立检查命令为 `node --conditions=crystal --test 'examples/veilward/hero/test/*.test.ts'`。
