# 用渲染图管理通道和纹理

`@crystal/graph` 按输入和输出名整理同步的渲染通道。每份资源只能有一个写入者。要表达写入前后的两个版本，可以分别称为 `color.before` 和 `color.after`。导入的资源由宿主提供。图的最终输出由宿主管理，例如本帧的画布视图、向下游传递的 HDR 纹理或跨帧历史。

## 编译一次，重复执行

下面的代码创建一条亮度提取、两次柔化和合成的路径。`encode` 代表宿主提供的四个着色函数，负责把每个通道的绘制指令写入同一条命令编码器。它们在 `draw` 中同步调用。完整代码可参考[内置后处理](../packages/post/src/graph.ts)。

```ts
import { compileGraph } from "@crystal/graph";
import { createGraphTextures, type GraphTextures } from "@crystal/graph/textures";
import type { Frame, Memory } from "@crystal/engine";

type Blur = (encoder: GPUCommandEncoder, input: GPUTextureView, output: GPUTextureView) => void;
type Context = { frame: Frame; source: GPUTextureView; textures: GraphTextures };

function createBlur(
  device: GPUDevice,
  memory: Memory,
  width: number,
  height: number,
  encode: { extract: Blur; horizontal: Blur; vertical: Blur; display: Blur },
) {
  const plan = compileGraph<Context>(
    [
      {
        name: "Extract",
        reads: ["image"],
        writes: ["bright"],
        run: ({ frame, source, textures }) =>
          encode.extract(frame.encoder, source, textures.view("bright")),
      },
      {
        name: "Horizontal",
        reads: ["bright"],
        writes: ["row"],
        run: ({ frame, textures }) =>
          encode.horizontal(frame.encoder, textures.view("bright"), textures.view("row")),
      },
      {
        name: "Vertical",
        reads: ["row"],
        writes: ["soft"],
        run: ({ frame, textures }) =>
          encode.vertical(frame.encoder, textures.view("row"), textures.view("soft")),
      },
      {
        name: "Display",
        reads: ["soft"],
        writes: ["screen"],
        run: ({ frame, textures }) =>
          encode.display(frame.encoder, textures.view("soft"), frame.view),
      },
    ],
    { inputs: ["image"], outputs: ["screen"] },
  );
  const color = { width, height, format: "rgba16float" as const };
  const textures = createGraphTextures(
    device,
    plan,
    { bright: color, row: color, soft: color },
    { memory },
  );
  return {
    draw(frame: Frame, source: GPUTextureView) {
      plan.run({ frame, source, textures });
    },
    inspect() {
      return { ...plan.inspect(), transients: textures.inspect() };
    },
    destroy: textures.destroy,
  };
}
```

在这个例子中，`bright` 最后一次出现于水平柔化通道，`soft` 到下一通道才写入。二者可以复用一个纹理。`row` 同时被两次柔化使用，必须独占另一张纹理。假设所有中间纹理均为 1024 × 512 的 RGBA16F，三份逻辑数据占 12 MiB，实际分配两个槽共 8 MiB。分辨率或格式变更时重建，在旧图最后一次提交之后调用 `destroy()`。

## 依赖、裁剪和分配

- 通道声明顺序可与执行顺序不同。编译从 `outputs` 和 `sideEffect: true` 的通道反向找到需要的依赖，按依赖先后执行。无输出的读回通道可声明副作用。重复通道名、重复写入、缺少生产者与循环都在编译时拒绝，包含未激活的分支。
- `plan.inspect()` 列出执行和被裁剪的通道。`plan.slots({ bright: "hdr", row: "hdr", soft: "hdr" })` 仅计算寿命和槽号。适合需要自管缓冲区或纹理的宿主，自行给出能表示兼容性的键。相同通道内读取和写入的资源寿命重叠。未指定的中间资源继续由宿主管理。
- `@crystal/graph/textures` 是可选入口。声明纹理可带维度、层数、mip 层数、采样数、用途及可选视图格式。默认用途为渲染附件和采样。只有描述一致且寿命没有交叉的资源才能复用。被裁剪的输出不分配。未知名字、外部输入或最终输出都不能当作瞬态资源。
- 分配前一次性向[资源管理器](resources.md)申请物理槽的总预算。多个逻辑名共享同一个 WebGPU 纹理和默认视图。按需调用 `textures.get(name)` 获取底层纹理，创建自定义视图。格式和用途组合仍须满足设备支持范围。不要销毁借用的纹理或把内容保留到约定寿命之外。每次写入必须完整覆盖或先清空，不能依赖槽内的历史内容。
- `textures.inspect()` 给出 `physical` 物理槽数、`vram` 估算字节、`saved` 复用节省字节与 `slots` 各资源的首末通道序号。将这些只读数据交给[操作目录](agent.md)，即可按需诊断。千灯山的 `garden.stats` 返回 `post.transients`。辉光使用四种尺寸，通常需要四个物理槽，关闭后为零。

## 提交和追踪

由引擎调用的绘制函数共用同一帧的编码器。独立使用时可从 `@crystal/gpu` 导入 `submitCommands`，通过 `onFrameAbort(encoder, cleanup)` 注册同步录制失败的回收动作。设备丢失、异步校验失败或裸编码器需要宿主另行处理。

[帧追踪](engine.md#按帧检查性能)能区分嵌套通道与 CPU 自身耗时。GPU 时间戳需要特性可用且调用 `timedPass`。在真实设备上执行 `pnpm test:gpu`，其中 `checkGraphTextures` 在一次提交中保存第一种颜色、覆盖可复用槽，再核对两种输出像素和队列完成后的预算归还。`checkGraphTextureBoundaries` 验证不同尺寸、用途和格式无法共用槽。
