# 引擎入口与生命周期

`@crystal/engine` 把一个 ECS 世界、一个 WebGPU 画布和一个操作目录放在同一条更新路径上。通过引擎安装的模块可以同时声明玩法系统、绘制函数、可发现的操作与释放函数。需要验证纯逻辑时，直接使用 `@crystal/core` 的同一个 `Game` 调度器。

```text
玩家输入 ────────┐
                ├─→ send → input → update → physics → late → 已完成的模拟步
Agent 公开操作 ──┘                             ↕                   ↓
                                          Jolt Worker       draw → WebGPU
                                                                 ↓
                                                   状态检查、像素采样、诊断
```

## 最小场景

```ts
import { createEngine, component, operation, schema as s } from "@crystal/engine";

const canvas = document.querySelector("canvas");
if (!canvas) throw Error("Missing canvas");
const engine = await createEngine<number>(canvas);
const tint = component<{ blue: number }>("tint");
engine.world.set(engine.world.create(), tint, { blue: 0.25 });

engine.use({
  name: "ocean",
  systems: [
    {
      phase: "update",
      run({ world, inputs }) {
        for (const value of inputs) world.singleton(tint).blue = value;
      },
    },
  ],
  draw({ encoder, view }) {
    const blue = engine.world.singleton(tint).blue;
    encoder
      .beginRenderPass({
        colorAttachments: [
          { view, clearValue: [0.02, 0.12, blue, 1], loadOp: "clear", storeOp: "store" },
        ],
      })
      .end();
  },
  operations: [
    operation({
      id: "ocean.tint",
      summary: "Set blue intensity on the next simulation tick",
      permission: "write",
      input: s.object({ blue: s.number({ minimum: 0, maximum: 1 }) }),
      run: ({ blue }) => engine.send(blue),
    }),
  ],
});

canvas.addEventListener("pointerdown", () => engine.send(0.6));
engine.resize(800, 450, devicePixelRatio);
engine.start();
const agent = engine.connect(["read", "write", "debug"]);
await agent.invoke("game.pause");
await agent.invoke("ocean.tint", { blue: 0.6 });
await agent.invoke("game.step", { count: 1 });
console.log(await agent.invoke("gpu.sample", { x: 10, y: 10 }));
engine.start();
```

实际应用应在卸载时解除事件监听并执行 `await engine.dispose()`。模块拥有其创建的网格、纹理、管线和其他外部资源，画布与设备由引擎持有。默认连接权限为空。仅向可信的调试宿主提供写入与调试权限。

## 一帧的约束

- 引擎启动时处于暂停状态，`start()` 跟随屏幕刷新。按 `hz` 累积更新次数，通过 `maxSteps` 限制追帧。异步系统完成前不会发布本次模拟步或启动下一帧。期间收到的新输入进入下一步。
- 模块的 `draw` 按安装顺序执行。绘制函数同步编码到同一帧的 `encoder` 和 `view`，只读玩法状态。第一个通道清屏，叠加层保留先前内容。引擎在所有模块完成后统一提交。
- `await engine.pause()` 等待在途工作结束。`await engine.step(n)` 暂停并精确推进 n 次，最后绘制一帧。`await engine.render()` 只重绘。`await engine.capture()` 重绘并异步返回当前 RGBA8 像素。捕获不更改游戏时间。
- `await engine.unuse(name)` 卸载模块，同时注销绘制和操作。依赖仍存在时拒绝卸载。销毁时按逆序清理。world、插件与资源的归属边界见[架构决定](adr/0002-ecs-gameplay.md)。
- 失败时自动帧循环停下，`game.status` 给出最近错误和已完成的序号。对已经修改过组件的失败系统没有事务回滚，应从已知场景重建。通过 `gpu.inspect` 查看设备丢失和最近验证错误。设备丢失后需重建画布资源。

引擎持有共享的[资源预算](resources.md)。模块在分配前登记成本，卸载时释放自己的预留或租约。引擎销毁时关闭缓存并等待已提交的 GPU 命令完成。

在 `draw(frame)` 中通过 `frame.afterSubmit(callback)` 注册只对这次提交有效的回调。最后一个绘制模块完成编码并提交后，回调按注册顺序运行。可用它启动[页反馈读回](virtual-texture.md)。提交并不保证 GPU 已完成，释放在途资源仍需等待队列。

## 预览当前画面

`gpu.preview` 需要 `debug` 权限。它会调用 `engine.capture()`，读取 WebGPU 输出再编码为 PNG，保持纵横比并且不会放大原图。`maxWidth` 和 `maxHeight` 均为可选整数，各自默认为 640，范围为 1 至 1024 像素。尺寸限制只作用于输出图像，GPU 读回仍按原画布尺寸进行。建议按需调用。

```ts
const preview = await engine.connect(["debug"]).invoke("gpu.preview", {
  maxWidth: 480,
  maxHeight: 320,
});
```

成功时，浏览器端的 `preview.value` 包含 `type`、`mimeType`、`width`、`height` 和 Base64 编码的 `data`。[MCP 桥接层](agent.md) 把图像交给客户端的原生图像块。预览不会主动推进模拟。要比较两个确切的模拟步，请先暂停帧循环。
