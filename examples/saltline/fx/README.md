# 赛车特效

将 `speedSurfaceWGSL` 拼入渲染器的 `surfaceWGSL`。创建时传入与渲染器共用的内存预算。注册顺序保证碰撞、增压门与终点事件先由驾驶系统确认。

```ts
const fx = createSpeedFx(renderer, memory);
game.use(physicsSystem(solver)).use(driving).use(fx);
fx.update(eye, time, alpha);
const scene = [...worldBatches, ...groupCars(cars), ...fx.batches];
```

每次渲染前更新特效。传入与车辆相同的 `interpolatePose` 插值系数，暂停时取 1，并固定场景时间。系统在 `late` 阶段消费当前步的比赛事件，用独立随机流与 `ParticlePool` 积分。重开清空粒子和随机流。同一帧参数重复调用不会消耗随机数。卸载游戏会调用 `fx.dispose()`，允许重复释放。

变体 30 至 38 参与场景深度测试，不投射阴影。过门碎片（变体 36）只在菱形轮廓内写入深度。冲线彩纸（变体 37）也写入深度，寿命末段逐渐收缩。两者重叠时按每个像素的深度遮挡。其他特效使用透明实例批次。每辆车的两股尾焰各有一层收束的高温焰芯和一层随气流消散的外焰。左右喷流相位不同，每股都从钛管口内部发射。局部灯光跟随插值后的车体，贴地光斑用渐隐网格补充光源以外的拖尾。后轮接地、打滑与制动控制玩家的胎痕和烟。碰撞事件只包含双方编号，火花起点按护栏侧或对手车相对位置估算。过门光弧中间镂空。冲线彩纸在玩家前方沿道路方向抛出。烟与火星的薄片会随视角调整，透明物体重叠使用渲染器的批次顺序。

`fx.stats` 提供上次绘制的尾焰数与批次数，以及当前的 `marks`、`smoke`、`embers`、`sparks`、`shards`、`waves`、`paper`、粒子总数 `alive` 和各粒子池累计丢弃量 `dropped`。固定步测试覆盖九门通关、回放、重开、预算失败和护栏碰撞。浏览器脚本用真实 Jolt 与 WebGPU 在独立临时目录生成五张 2560 × 1440 画面，并比较开关特效的同帧像素。

```sh
node --conditions=crystal --test examples/saltline/fx/test/*.test.ts
node examples/saltline/fx/test/gallery.mjs
```
