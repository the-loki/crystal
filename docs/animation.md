# 在固定步中播放骨骼动画

`@crystal/animation` 把播放进度放在 [ECS](gameplay.md) 的 `animation` 组件中。系统每个固定步推进一次，重绘或读取 Agent 状态不会改变时间。只需要手动采样时，可直接使用 [GLB 导入器](gltf.md) 的 `sample` 和 `blend`。

## 让角色动起来

下面的函数接收画布和带有至少一个片段的 GLB 字节。模型以米为单位，站在原点附近。示例使用 CPU 蒙皮，并且只为这个画布创建一台渲染器。

```ts
import { animation, type AnimationInput, animationSystem, player } from "@crystal/animation";
import { animationOperations } from "@crystal/animation/agent";
import { createEngine } from "@crystal/engine";
import { camera } from "@crystal/geometry";
import { loadGLB } from "@crystal/gltf";
import { Renderer } from "@crystal/renderer";

export async function preview(canvas: HTMLCanvasElement, bytes: Uint8Array) {
  const engine = await createEngine<AnimationInput>(canvas, { hz: 60 });
  const { world, surface, resources: memory } = engine;
  const { device, format } = surface;
  try {
    engine.use({ ...animationSystem(), operations: animationOperations(engine) });
    const renderer = new Renderer(device, format, { memory });
    engine.use({ name: "display", systems: [], dispose: () => renderer.destroy() });
    const model = await loadGLB(bytes, { device, renderer, memory });
    const entity = world.create();
    engine.use({
      name: "actor",
      requires: ["animation", "display"],
      systems: [],
      draw({ encoder, view, width, height }) {
        const eye = camera({ position: [0, 1.4, 4], target: [0, 1, 0], aspect: width / height });
        renderer.render(encoder, view, { width, height, camera: eye, batches: model.batches });
      },
      dispose() {
        world.destroy(entity);
        model.destroy();
      },
    });
    world.set(entity, animation, player(model, { clip: 0, loop: true }));
    engine.resize(800, 450, devicePixelRatio);
    engine.start();
    return { engine, entity };
  } catch (error) {
    await engine.dispose();
    throw error;
  }
}
```

调用 `await engine.unuse("actor")` 可单独卸载角色，调用 `await engine.dispose()` 释放整个场景。动画插件只推进组件，不拥有模型、渲染器或租约。先移除组件与绘制引用，再销毁模型或归还[资产租约](assets.md)。设备丢失后重建 GPU 资源。

已有场景只需安装一次 `animationSystem()`，再把播放器挂在对应实体上。[Spatial](spatial.md) 可以直接用 `spawn(world, { position: [2, 0, 0] }, model)` 创建挂载点。多个挂载点可展示同一个姿势。一个可变模型只允许一个播放器，独立动作需要独立加载的模型。蒙皮姿势会改变顶点，仅复制实例矩阵无法得到不同姿势。

## 播放、混合和标记

片段编号从 0 开始，也可以使用唯一的片段名。所有时间均为片段内的绝对秒数，`fade` 使用模拟秒。下面假设 `run` 至少长 1.2 秒，`idle` 也存在。

```ts
import { animation, animationEvent, player } from "@crystal/animation";

world.set(
  entity,
  animation,
  player(model, {
    clip: "run",
    start: 0.2,
    end: 1.2,
    loop: true,
    markers: [
      { clip: "run", time: 0.35, name: "left" },
      { clip: "run", time: 0.85, name: "right" },
    ],
  }),
);
engine.send({ entity, change: { action: "play", clip: "idle", fade: 0.18 } });
engine.send({ entity, change: { action: "speed", speed: 0.7 } });
```

在相同模块或更晚注册的系统中，用 `events.read(animationEvent)` 读取本步事件。推荐在 `late` 处理脚步、特效和动作结束。每项有 `tick`、`sequence` 和 `value`。值包含 `entity`、`clip`、`time` 与 `type`，标记还有 `name`。编写系统时也可以对已有组件调用 `control(state, change)`。来自页面、设备或 Agent 的指令通过 `engine.send` 入队，才能随输入录像重放。

| 操作               | 行为                                                                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `play`             | 从片段或切片的起点开始，负速度从末端开始。本步即推进。默认整段、循环、速度 1。零时长片段只采样一次。切片须至少 1 纳秒。                                  |
| `play` 带正 `fade` | 两个片段各按自身速度前进，平滑改变局部姿势权重。仅目标片段发事件。过渡中再请求过渡只保留最后一个，当前过渡完成后的下一步执行。直接切换与跳转清空等待项。 |
| `speed`            | 接受 −16 到 16。0 固定当前片段时间，过渡仍按模拟时间推进。                                                                                               |
| `pause`、`resume`  | 冻结与恢复当前片段、过渡和等待项。                                                                                                                       |
| `seek`             | 按切片边界限制时间，立即结束过渡。本步只采样目标时刻，不补发标记，不改变暂停状态。                                                                       |

同一步先按入队顺序处理指令，再按实体 ID 升序推进。正放触发区间为 `(旧时间, 新时间]`，倒放为 `[新时间, 旧时间)`，同一时刻按标记声明顺序。首次播放不触发起点标记。越过边界时依次触发离开端标记、`loop`、进入端标记。单次播放发一次 `complete` 并保持末帧。一个播放器最多 128 个标记。极短切片每步最多逐圈发送前 8 次循环，额外完整循环合并为一个带 `count` 的 `skipped`，剩余不足一圈的部分正常处理。

动画系统也可驱动程序化属性。目标只需提供 `animations: [{ name, duration }]` 与 `sample(clip, seconds)`，需要过渡时再实现 `blend(from, fromSeconds, to, toSeconds, weight)`。混合不同输入类型时给 `animationSystem<Input>(input => input.kind === "anim" ? input.command : undefined)` 一个投影，再为 `animationOperations({ world, send: command => engine.send({ kind: "anim", command }) })` 提供对应封装。

## Agent 操作

按需从 `@crystal/animation/agent` 引入操作。只给连接授予所需权限。未安装操作时不需要 Agent 包。

| 名称                | 权限  | 参数和结果                                                                                                                                                      |
| ------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `animation.state`   | read  | `{ entities: [1, 2] }` 返回片段、时间、速度、暂停、混合与等待状态，不返回 GPU 对象。                                                                            |
| `animation.clips`   | debug | `{ entity: 1, offset: 0, limit: 16 }` 返回片段、时长和标记。                                                                                                    |
| `animation.joints`  | debug | `{ entity: 1, skin: 0, offset: 0, limit: 16 }` 返回所选骨架的版本、关节名称和模型空间坐标。骨架序号对应 `model.skins` 中的顺序。                                |
| `animation.control` | write | `{ entity: 1, change: { action: "seek", time: 0.4 } }` 先校验再通过同一条输入路径排队。结果 `queued` 只表示是否入队。暂停引擎时需再调用 `await engine.step()`。 |

## 选择蒙皮后端

默认 CPU 路径计算加权顶点、逆转置法线、切线和精确局部包围盒，复用动态顶点缓冲。大网格可以选择计算着色器。两种方式都在采样时更新，关节矩阵完全相同时跳过变形。

```ts
import { gpuSkin } from "@crystal/gltf/gpu";

const model = await loadGLB(bytes, { device, renderer, memory, skinning: gpuSkin });
```

GPU 后端每份不同网格在姿势改变时上传关节矩阵并提交一个计算通道。只在[独立计算与绘制范围](https://www.w3.org/TR/webgpu/#programming-model-resource-usages)分别写入和读取顶点。主画面、深度、普通阴影和[虚拟阴影](shadows.md)共用结果。每个关节保存受其影响的绑定顶点范围，CPU 变换这些范围再取并集的外包盒。非负权重归一化后顶点总在其中。这个盒子有时偏大，换来无须回读。变形帧输出零运动矢量，后续静止帧恢复刚体运动追踪。当前未保存上一帧的逐顶点位移，快速变形在时域重建时仍可能拖影，跳切可设置 `resetHistory: true`。

CPU 保留绑定数据、关节索引及权重和变形结果。GPU 释放输入暂存，每个顶点另用 48 字节显存保存绑定数据，有切线时为 64 字节，另计每网格每关节 64 字节显存和 24 字节 RAM。两者还需模型矩阵、几何和材质预算。GPU 路径受单个存储绑定大小和计算调度限制，超限或预算不足会失败并回收资源。调用者可选择 CPU 后端重试。每帧先采样，再编码并提交该姿势的绘制，再改变姿势。

用 `pnpm test:gpu` 可复跑 `checkSkinWorkload`。下表来自 Chromium、NVIDIA Blackwell 的一次合成测试，单网格、64 关节、每顶点四权重、无切线。每组连续更新 8 次，再等一次队列排空。预热 2 组后取 5 组均摊单次时间的中位数。时间包含姿势求解、提交和队列等待，未含绘制。预算为加载后相对空渲染器的增量，不含浏览器驱动和输入字节。

| 顶点数  | CPU 时间 | GPU 时间 | CPU 路径 RAM / 显存 | GPU 路径 RAM / 显存 |
| ------- | -------- | -------- | ------------------- | ------------------- |
| 3,000   | 0.28 ms  | 0.33 ms  | 0.39 / 0.16 MB      | 0.023 / 0.30 MB     |
| 30,000  | 2.76 ms  | 0.10 ms  | 3.74 / 1.56 MB      | 0.023 / 3.00 MB     |
| 120,000 | 9.01 ms  | 0.31 ms  | 14.90 / 6.24 MB     | 0.023 / 12.00 MB    |

短任务容易受浏览器计时粒度和队列调度影响，应使用目标设备与真实场景重新测量。像素回归另用自制 GLB 验证旋转、渐变、法线贴图、两种阴影、静止缓存及销毁。执行 `node --conditions=crystal --test 'packages/gameplay/animation/test/*.test.ts' 'packages/content/gltf/test/*.test.ts'` 可独立验证采样、事件、授权与重放。
