# 雨幕遗庭 · 战斗特效

```ts
import { createCombatFX, combatSurfaceWGSL } from "./fx/index.ts";

const view = new SceneView(device, format, {
  memory: engine.resources,
  surfaceWGSL: [worldSurfaceWGSL, heroSurfaceWGSL, foeSurfaceWGSL, combatSurfaceWGSL].join("\n"),
});
const fx = createCombatFX(view.renderer, { memory: engine.resources, groundY: 0 });
const batches = [...scene.batches, ...hero.batches, ...foes.batches, ...fx.batches];

// 每个 60 Hz 固定步的 late 阶段调用一次。
fx.step({ time, hero: heroInput, foes: foeInputs, hits, warnings, projectiles });

// 每个绘制帧一次，传入相同时间基准的游戏秒数与相机世界坐标。
const strikeLights = fx.update(camera.position, time);
view.render(encoder, target, { ...scene, camera, time, batches });
```

`step` 只接收本步的动作与战斗事件。即使渲染跳帧，依然逐步保留真实剑尖、握柄与冲刺时关节的短期轨迹。近战、炮口蓄能、首领举臂、斧刃雷电和觉醒跟随角色的动作进度。`foes` 顺序与六个敌人槽位一致。隐藏敌人会清除该槽未完成的预警蓄能和武器轨迹。

- `hits` 为一次性 `CombatHit[]`。在实际命中或事件发生的步传入，下一步无需重复。每项都要给出世界坐标 `position` 和 `kind`。`hit` 和 `hurt` 分别表示命中与玩家受伤，`block` 触发格挡闪光，`launch` 位于炮口，`slam` 和 `lightning` 生成冲击、落雷与逐步冷却的地面裂痕。`death` 从受击位置放出立体铠甲碎片，`victory` 从战利品脚下升起霞光。两道光束将实灯带回时轮，场上仍在发光的裂纹会在 1.19 秒内熄灭。宿主自行控制敌人的倒地和消隐时间。
- 命中可传世界方向 `direction` 来决定火花主方向与格挡亮环的法线。默认 `power` 为 1，首领解体可取 2。显式 `radius` 可让冲击波边缘对齐玩法半径。第二阶段传 `stage: 2` 使用紫色能量。守时者展翼时，时轮两侧的电弧沿空间曲线注入胸甲，远端锚点跟随场景中时轮的中心坐标。
- 玩家蓄力时，`hero.action` 为 `burst` 且 `phase` 处于 0 到 0.51 之间，青金阵纹跟随脚下位置收拢。中断动作会立即撤去阵纹。释放那一步传入 `{ kind: "burst", position: [x, 0.02, z], radius: 7.4 }`，六道剑光沿冲击波展开，0.315 秒抵达外缘，余辉在 1.17 秒内消退。碰撞与伤害由宿主在命中步结算。
- 药瓶回复传 `{ kind: "heal", position: [x, 1.1, z] }`，金绿色光点聚向使用瞬间的胸口坐标。成功弹刀传 `{ kind: "parry", position, direction }`，在武器交点以 `direction` 为法线亮起青金交叉光，火花沿该方向溅出。两者都是单步事件。
- `warnings` 每步传当前仍有效的 `CombatWarning[]`。圆形预警使用 `slam`、`lightning`，扇形使用 `sweep`、`strike`。传入地面中心 `position`、半径 `radius` 和从开始到命中归一化的 `phase`，近战可带用于画外提示的攻击者世界坐标 `source`。扇形另传弧度制 `yaw`、`halfAngle`。零偏航朝 +Z。宿主取消技能时停止传入预警即可。
- `projectiles` 每步传当前 `CombatProjectile[]`，每项包含 `position` 和每秒的世界速度 `velocity`，可传 `radius`、`stage`。轨迹不参与物理碰撞。

`update` 返回本帧的落雷点光源。将它们和其他动态光源一并交给渲染器的 Forward+ 灯光网格。闪电形状以落点和命中时间为种子，在电弧消散的 0.44 秒内保持同一路径。冲击波的两圈波纹共享一个地面四边形，片元着色器计算扩散和衰减。

`update` 用相机方向构建发光边缘、碎片和火花。特效以 650 号透明材质提交，保留 650–699 的自定义表面区间。渲染器处理遮挡与预曝光，透明层不写深度、运动向量和 AO 法线，参与主视图的雾、时间抗锯齿与泛光。后处理雾和时间重建会沿用后方不透明表面的深度，强反差边缘可能有短暂残留。冲刺剪影基于关节近似，地裂与火花以 `groundY` 为水平地板，适用于平坦交战区。

每步最多保留 12 处预警、64 颗弹丸和最近 40 次仍活跃的冲击。三个动态网格总容量 2,688 个四边形，按需上传，闲置时不提交实例。`fx.stats` 的 `quads` 和 `capacity` 是本帧已写面数和容量，`uploaded` 为本帧上传字节，`bytes` 为 CPU 顶点暂存字节。`impacts` 是当前事件数，`rejected` 累计统计超出输入上限的项目数。`discarded` 是本帧超额的四边形数，`omitted` 是网格已满时整批略过的旧事件数。显存由渲染器记账。

重开或跳转录像时调用 `fx.reset()`，时间倒退也会自动清空历史。先 `fx.destroy()` 再释放视图。独立验证可执行 `node --conditions=crystal --test 'examples/veilward/fx/test/*.test.ts'`。
