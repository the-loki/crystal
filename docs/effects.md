# ECS 粒子与 WebGPU 特效

`@crystal/effects` 将发射和寿命推进放在 ECS 的 `late` 阶段，使用独立种子。渲染器只负责把位置、颜色和尺寸上传给实例化面片，重复绘制同一模拟步不会使粒子老化。可以单独导入模拟，也可以通过 `pool.each` 将结果交给 2D 精灵批次。

```ts
import { burst, createParticles, emitter, ParticleRenderer } from "@crystal/effects";

const fx = createParticles(2048, 7, engine.resources);
const sparks = new ParticleRenderer(
  engine.surface.device,
  engine.surface.format,
  2048,
  engine.resources,
);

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

## 粒子预算与释放

`ParticlePool`、`createParticles` 和 `ParticleRenderer` 的最后一个参数可选，传入同一个 [Memory](resources.md) 可让模拟与绘制共享预算。设容量为 n。

| 资源           |  RAM 字节数 | 估算 VRAM 字节数 |
| -------------- | ----------: | ---------------: |
| 粒子池         |     136 × n |                0 |
| 实例上传与渲染 | 32 × n + 80 |      32 × n + 80 |

池中每个槽位存储 17 个双精度数，粒子过期后重用槽位。`each` 将粒子快照交给回调。渲染器通过 `pool.writeInstances(target)` 直接填充 `Float32Array`，每粒子写入位置、尺寸和 RGBA 共 8 个数，返回写入的浮点数个数。渲染器另有 80 字节的相机数据。

卸载 `createParticles` 插件时会移除 ECS 单例并销毁池。独立创建的池需要调用 `pool.destroy()`。在最后一次提交绘制命令后调用 `sparks.destroy()`，CPU 数组立即释放，显存等待 GPU 队列完成。容量超出预算时构造函数抛出 `BudgetError`，已经申请的部分会归还。

## 烟花与拖尾

`FireworkRenderer` 在 GPU 上按每枚礼花的年龄计算升空、爆闪、两层球形轨迹与下坠余烬。将它连接到[场景通道](renderer.md#在场景通道内补绘)，便可复用深度、HDR 和已有的辉光处理。

```ts
import { FireworkRenderer } from "@crystal/effects";
import type { Frame } from "@crystal/renderer";

const sky = new FireworkRenderer(device, "rgba16float", { memory, msaa: true });
const overlay: Frame["overlay"] = (pass, frame) => {
  const { camera, width, height } = frame;
  sky.draw(pass, camera.viewProjection, width, height, [
    {
      origin: [0, 24, -36],
      radius: 8,
      age: (frame.time ?? 0) - 1,
      color: [1, 0.25, 0.014],
      seed: 13,
      willow: 0.8,
    },
  ]);
};
```

- 把 `overlay` 放入场景的 `Frame`。世界坐标 `origin` 是爆点，`radius` 是展开半径，`color` 是线性 RGB。年龄以秒计，从 −0.86 秒开始升空，0 秒爆发，约 2.46 秒后熄灭。`willow` 在 0 到 1 之间控制尾迹长度和下坠程度，相同种子和时刻会复现同一组火花。
- 每次提交前每个实例绘制一次，单次最多 8 枚，每枚 136 颗火星，每颗火星一枚亮点加七段拖尾。使用加色混合与只读深度测试。主深度为 `depth32float`，使用反向 Z 的 `greater-equal` 比较。`msaa: true` 打开四倍采样。时域场景传入 `motion: true`，使用单采样，保留原有速度目标。火花没有独立运动矢量，可能产生时域残影。
- [千灯山](../examples/momiji/festival.ts)为湖面镜像创建第二个实例，通过 `sparkScale` 调整低分辨率下的火星宽度。每个视图的 CPU 数组和 GPU 常量各占 `FireworkRenderer.bytes` 字节，目前各 464 字节，传入 `memory` 便可共享预算。最后一次提交后调用 `sky.destroy()`，显存等队列完成后退账。

## 跟随视点的三维雨场

`rainMesh` 和 `createRain` 生成索引三角形，交给普通透明材质绘制。每滴雨由 WebGPU 计算生成四个顶点，地形与物体用深度遮挡它们。在相机周围分八组做周期平移，组间速度不同。粒子位置从模拟时间直接求得，倒带和切镜不需要播放历史。每帧在 CPU 端用双精度把位移缩回一周期，再上传 192 字节。

```ts
import { createRain, rainMesh } from "@crystal/effects";
import { transform } from "@crystal/geometry";
import type { Batch } from "@crystal/renderer";

const mesh = renderer.createDynamicMesh(rainMesh(16384), "storage");
const rain = createRain(device, mesh.vertex, { memory, seed: 72341 });
const model = transform();
const batch: Batch = {
  mesh,
  pbr,
  surface: "custom",
  instances: [{ model }],
  transparent: true,
  castShadow: false,
};

// Encode this before the renderer consumes the mesh.
if (rain.encode(frame.encoder, { eye, time, velocity, strength, radius: 32 })) {
  mesh.invalidate([-34, -34, -34], [34, 34, 34]);
  model.set(eye, 12);
  batches.push(batch);
}
```

- `time`、`shutter` 的单位为秒，`eye`、`radius`、`maxLength` 用米。相机速度 `velocity`、XZ 风速 `wind` 和下落速度 `speed` 用米每秒。默认速度为 12，曝光为 1/90 秒，条纹最长 1.6 米。半宽 `width` 为距离的倍数，默认 0.00076。包围盒半径应覆盖雨场半径、最长条纹的一半及最大半宽。
- `strength` 取 0 至 1。干燥时 `encode` 返回 `false`，跳过该批次。雨滴只靠相机深度遮挡，室内需由场景体积抑制降雨。每视图单独创建雨场，绘制后先提交再编码新的一帧。
- 自定义 `pbr` 决定外观。UV 的两个轴从 −1 到 1，横向为雨线半宽，纵向沿雨线。顶点色 R 是淡入淡出后的强度，G 是逐滴随机值，A 为速度系数。参考[飞行示例的雨线着色](../examples/heliograph/weather/rain.ts)。
- 每滴雨占 192 字节顶点和 24 字节索引。雨场借用网格顶点缓冲，`rain.inspect()` 返回网格容量、计算次数和参数空间。场景退出时调用 `rain.destroy()` 并销毁自有材质和网格。没有导入雨场的应用无需创建这些资源。
