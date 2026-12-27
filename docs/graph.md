# 用渲染图管理通道和纹理

`@crystal/graph` 按输入和输出名整理同步的渲染通道。每份资源只能有一个写入者。要表达写入前后的两个版本，可以分别称为 `color.before` 和 `color.after`。导入的资源由宿主提供。图的最终输出由宿主管理，例如本帧的画布视图、向下游传递的 HDR 纹理或跨帧历史。

## 编译一次，重复执行

下面的代码创建一条亮度提取、两次柔化和合成的路径。`encode` 代表宿主提供的四个着色函数，负责把每个通道的绘制指令写入同一条命令编码器。它们在 `draw` 中同步调用。完整代码可参考[内置后处理](../packages/screen/post/src/graph.ts)。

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

## 动态切换、检查与挂载

一个游戏经常需要在同一相机上试验不同渲染路径。固定的通道集合可以直接用 `compileGraph`，通过 `plan.explain()` 查看通道读写、激活状态、外部输入、输出和中间资源寿命。需要运行时切换时使用同一编译器上的 `RenderGraph`。

```ts
import { RenderGraph } from "@crystal/graph";

type View = {
  forward(): void;
  fog(quality: string): void;
  grade(): void;
  capture(): void;
};

const graph = new RenderGraph<View>(
  {
    outputs: ["screen"],
    choices: { fog: ["off", "height", "volume"] },
  },
  ({ fog }) => [
    { name: "Forward", writes: ["color", "depth"], run: (v) => v.forward() },
    ...(fog === "off"
      ? []
      : [
          {
            name: "Fog",
            reads: ["color", "depth"],
            writes: ["fogged"],
            run: (v: View) => v.fog(fog),
          },
        ]),
    {
      name: "Grade",
      reads: [fog === "off" ? "color" : "fogged"],
      writes: ["screen"],
      run: (v) => v.grade(),
    },
  ],
);

const trial = graph.preview({ fog: "volume" });
graph.select({ fog: "volume" }, trial.revision);
const detach = graph.use("camera", (passes) => [
  ...passes,
  { name: "Capture", reads: ["screen"], sideEffect: true, run: (v) => v.capture() },
]);
graph.run(view);
detach();
```

第一项为默认值。`preview` 只计算备选计划，`select` 同时应用一组选择。`use` 给可信的代码模块传入只读的通道清单和当前选择，返回的清单可以增加、移除、替换通道和重新指定依赖。卸载会重新检查其余扩展。缺失资源、循环依赖、版本过期或执行期间修改都会失败，现有计划保留。构建和扩展函数必须无副作用，具体编码和资源写入留给 `run`。

图负责逻辑依赖。宿主提供真实纹理、绑定和生命周期，且要保证格式、尺寸、采样数和读写用途匹配。扩展需要原场景不存在的数据时，生产者也要提供相应输出。例如[体积雾](fog.md)需要前向通道保留可采样的深度，时域重建还需要速度和投影信息。图修订或目标尺寸变化后，按新计划创建瞬态纹理，重置失效的历史，待旧命令提交再释放旧资源。依赖检查无法证明 WGSL 接口一定匹配，仍要通过 GPU 验证。

### 让智能体操作

从 `@crystal/graph/agent` 导入 `graphOperations(graph, "view")` 并注册到宿主操作目录。通过 `view.stats` 查看当前修订与可选项，`view.preview` 接受带有 `selection` 的对象，返回完整的依赖和生命周期。用 `view.select` 提交相同的 `selection` 与预览中的 `revision`。三者分别需要读取、调试和写入权限。修订只标识此图的计划，在图内进行并发编辑检查。注册表本身的修订号只标识当前可用的操作集合。

只有宿主提供的选项会出现在操作的输入模式中。运行时端点不接收脚本或 WGSL。编写新着色器、定义新通道和安装模块的代码型智能体与开发者一样使用 TypeScript 接口。
