# 雨幕遗庭 · 遗庭守卫

```ts
import { createFoes, foeSockets, foeSpecs, foeSurfaceWGSL } from "./foes/index.ts";

const view = new SceneView(device, format, {
  memory: engine.resources,
  surfaceWGSL: [worldSurfaceWGSL, heroSurfaceWGSL, foeSurfaceWGSL].join("\n"),
});
const foes = createFoes(view.renderer);
const batches = [...worldBatches, ...hero.batches, ...foes.batches];

// 各槽位从 ECS 取样。固定步可单独计算某个攻击的世界挂点。
const strike = foeSockets(5, inputs[5]);
const radius = foeSpecs[5].radius;

// 绘制前更新一次。返回值顺序与输入一致。
const contacts = foes.update(inputs);
view.render(encoder, target, { ...scene, batches });
```

六个槽位始终保留，按顺序传入六个 `FoeInput`。0–2 为持盾长戟卫，3–4 为飞翼炮，5 为持斧守门人。三名持盾卫共用同一片铜羽，按槽位排列出日轮、羽翼、双角三套额冠与盾饰，不改变武器挂点。参考碰撞半径分别为 0.47、0.49、1.35 米。飞翼以中心悬浮，圆盘、羽翼、武器和盾牌都可以越出碰撞范围。宿主负责角色控制、地面高度、移动和命中判定。

- 必填 `position` 为脚底中心或飞翼在地面的投影，`yaw` 为朝向弧度，`time` 为游戏秒数。世界 +Y 向上，零角面朝 +Z，+X 为角色左侧。
- 传入 `speed` 和累计路程 `distance` 驱动步态。省略路程时按当前速度匀速估算。`idle`、`walk`、`hit`、`down` 为通用动作。`phase` 是当前动作从 0 到 1 的进度，`weight` 为混合权重，默认 1。
- `hit` 为 0 到 1 的单体受击高亮，可叠加于攻击动作。光沿甲片边缘与磨损处传播，持盾卫的盾面、飞翼的机身与守时者的小腿最亮。交锋时正对剑士的一侧会短暂照亮周围地面和角色。`dead: true` 强制倒地，省略 `phase` 时直接显示最终姿态。移出场景传 `visible: false`，保留挂点并移除该槽的所有绘制实例。
- `head`、`core`、`tip`、`origin`、`left`、`right` 均为世界坐标。左右挂点对应手腕或翼端。刀尖与发射源可在固定步直接调用 `foeSockets(slot, input)` 取得，无需 WebGPU 设备或前帧数据。

| 槽位 | 动作     | 预警和建议取样点                                                     |
| ---- | -------- | -------------------------------------------------------------------- |
| 0–2  | `strike` | 蓄到 0.46，0.56 戟尖到正前方约 2.34 米，参考半角 0.92 弧度           |
| 3–4  | `shoot`  | 展翼、炮口蓄能，0.60 从 `origin` 发射，随后后坐                      |
| 3–4  | `evade`  | 0.50 侧倾最深，收拢外翼，宿主同步控制横移                            |
| 5    | `sweep`  | 0.40 蓄满，0.42–0.76 挥击，0.59 正前方约 5.29 米，参考半角 1.48 弧度 |
| 5    | `slam`   | 0.42 举斧至最高，0.62 在 `tip` 触地，冲击中心约在前方 2.70 米        |
| 5    | `storm`  | 0.55 张爪举臂，0.65 从 `origin` 放电                                 |
| 5    | `awaken` | 0.14–0.81 展开八枚翼片，余下动作保留 `stage: 2`                      |

当镜头紧贴守时者时，变体 552 在距镜头 1.67 至 3.14 米间按像素逐渐显示盔甲和武器。屏幕坐标固定采样，阴影与命中范围保持不变。运行 `node --test examples/veilward/foes/test/foes.browser.mjs` 可以在横、竖屏下检查长斧遮挡范围。

挥击时每步连接前后 `tip`，避免快速扫过的刀刃漏判。单次放电或发射应检测进度跨过目标值。近战、倒地与展翼均按游戏状态取样。模型采用关节动画，地面按局部平面处理，斜坡与交叉动作可能局部穿插。

六个槽共享三种材质、30 组网格，变体为 550–552，表面代码保留 550–599 区间。网格使用 `../hero/forge.ts` 的几何工具生成。`foes.stats` 报告单体三角形数、共享网格字节和批次数，显存由渲染器计入资源预算。卸载时先调用 `foes.destroy()`，再释放视图。独立检查命令为 `node --conditions=crystal --test 'examples/veilward/foes/test/*.test.ts'`。
