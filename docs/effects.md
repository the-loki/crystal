# ECS 粒子与 WebGPU 特效

`@crystal/effects` 将发射和寿命推进放在 ECS 的 `late` 阶段，使用独立种子。渲染器只负责把位置、颜色和尺寸上传给实例化面片，重复绘制同一模拟步不会使粒子老化。可以单独导入模拟，也可以通过 `pool.each` 将结果交给 2D 精灵批次。

```ts
import { burst, createParticles, emitter, ParticleRenderer } from "@crystal/effects";

const fx = createParticles(2048, 7);
const sparks = new ParticleRenderer(engine.surface.device, engine.surface.format, 2048);

engine.use({
  name: "fireworks",
  systems: [
    {
      phase: "update",
      run({ events, tick }) {
        if (tick % 60 === 1)
          events.emit(burst, {
            count: 24,
            origin: [0, 1, 0],
            velocity: [0, 2, 0],
            spread: [2, 2, 2],
            gravity: [0, -5, 0],
            life: 0.8,
            size: 22,
            color: [1, 0.62, 0.2],
          });
      },
    },
  ],
  draw({ encoder, view, width, height }) {
    sparks.render(encoder, view, fx.pool, camera.viewProjection, width, height);
  },
  dispose() {
    sparks.destroy();
  },
});
engine.use(fx);
engine.world.set(engine.world.create(), emitter, {
  rate: 8,
  life: 2,
  origin: [0, 0, 0],
  area: [1, 0, 1],
  velocity: [0, 1, 0],
});
```

安装顺序让发射事件先于粒子系统执行。持续发射器以每秒粒子数计，保留不足一个粒子的余量。`area` 与 `spread` 分别是初始位置和速度在三轴上的随机半幅。单次发射的 `count` 超过池剩余容量时丢弃超额请求，`fx.pool.inspect()` 给出容量、存活和累计丢弃数量。

`size` 与 `endSize` 单位为目标像素，默认从 1 过渡至 0。当前绘制使用屏幕加色叠加，不读取场景深度。请放在主场景之后、文字之前，每个渲染器在每次提交前调用一次。CPU 积分使用固定步和匀加速度，GPU 执行面片投影与着色。调试器可以独立观察发射命令与计数。
