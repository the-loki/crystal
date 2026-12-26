# WebGPU 时域抗锯齿

`@crystal/taa` 在场景分辨率上累积线性 HDR 颜色。适合观察斜边、远处栏杆和屋檐等不足一个像素的细节。它使用现有[渲染器](renderer.md)的单采样深度与运动向量，在[后处理](post.md)提取辉光、色调映射之前运行。UI 和不提供速度的粒子可以在后处理后叠加。

包独立安装。原来的渲染器和后处理器不启用此路径时，保留原有成本和行为。需要输出到更大的目标时，可使用同包的[时域超分](tsr.md)，或在后处理中开启空间缩放。`@crystal/temporal` 的[原生超分契约](temporal.md)是单独的宿主接口，这条浏览器路径只使用 WebGPU。

## 接入

下面的 `engine` 是已有的[引擎实例](engine.md)。应用用 `prepareScene(renderer)` 创建网格并返回一个读场景的函数。该函数每帧提供未抖动的 `camera`、`batches` 和可选的 `environment`、`resetHistory`。应用应为每个独立视图创建自己的渲染器、后处理器和历史。

```ts
import { Renderer } from "@crystal/renderer";
import { PostProcessor } from "@crystal/post";
import { TemporalAA } from "@crystal/taa";
import { taaOperations } from "@crystal/taa/agent";

const { device, format } = engine.surface;
const memory = engine.resources;
const post = new PostProcessor(device, format, { memory, hdr: true });
const renderer = new Renderer(device, post.sceneFormat, { memory, motion: true });
const taa = new TemporalAA(device, { memory });
const scene = prepareScene(renderer);

engine.use({
  name: "world",
  systems: [],
  operations: taaOperations(taa),
  draw({ encoder, view, width, height, time }) {
    renderer.render(encoder, post.source(width, height), {
      ...scene(width, height, time),
      width,
      height,
      time,
      msaa: false,
      jitter: taa.jitter(),
    });
    taa.resolve(encoder, post.sourceTexture(), renderer.temporalInputs());
    post.render(encoder, view, { bloom: 0.08, threshold: 1.2 });
  },
  dispose() {
    taa.destroy();
    post.destroy();
    renderer.destroy();
  },
});
```

`resolve` 将结果写回借用的场景纹理，保留超过 1 的高光，输出 Alpha 固定为 1。累积与写回各编码一个全屏通道，无需中间提交或 CPU 读回。若使用[渲染图](../packages/graph/src/index.ts)，可将累积通道声明为读取场景、深度、速度并写入新版本的场景颜色。后处理读取新版本。原始颜色在写回后不可再次使用。引擎统一提交命令，独立宿主应在录制同一视图下一帧前提交上一帧。

### 投影、剔除与历史

- `taa.jitter()` 返回八相位、均值为零的采样偏移，单位为渲染像素，向右、向下为正。重复查询不推进序列。把它传给 `frame.jitter`，保持应用的相机矩阵未抖动。渲染器会在投影、视锥和已启用的层级深度剔除中使用同一个偏移。自定义 CPU 粗剔除也要保留边缘半个像素的余量。
- 输入必须属于同一设备、同一视图和同一帧。颜色为可采样且可作渲染附件的 `rgba16float`，深度为可采样的 `depth32float`，速度为可采样的 `rg16float`。三者均为等大的二维单层、单级、单采样纹理。默认近端 0、远端 1。反向 Z 使用近端 1、远端 0，渲染器的 `temporalInputs()` 自动传递 `invertedDepth: true`。开启运动向量后不能同时启用 MSAA。
- 当前采样已经包含抖动。历史存在未抖动的像素网格上，读取坐标为当前像素位置加上从当前帧指向上一帧的未抖动像素速度，无需再叠加前后帧的抖动差。持续复用实例对象或提供稳定的 `motionId`。修改带版本号的批次后递增 `revision`，避免沿用旧变换。
- 首帧、尺寸变化和 `frame.resetHistory: true` 都会让本帧直接使用当前颜色。切镜、瞬移、时间跳转和不连续的场景切换由应用标记。应用主动调用 `taa.reset()` 可立即使颜色历史失效，并从首个抖动位置重新开始。使用[引擎或受管提交](engine.md#一帧的约束)时，同步中止的帧不会推进 `frames`，历史自动失效且 `lastReset` 为 `aborted`。若中途跳过了累积、自行丢弃了裸编码器或临时禁用效果，恢复时也应重置。关闭期间停止传入抖动。
- 当前场景颜色已乘以 `environment.exposure`。累积前程序以本帧与上帧的预曝光比换算历史颜色。后处理自己的 `exposure` 在累积之后生效。

### 遮挡和有效帧数

当前像素周围 3×3 范围的最近深度代表轮廓，使静止轮廓在前景和背景间交替采样时仍可累积。重投影对四个双线性采样点分别检查边界与深度，保留下来的原始权重不足一半时丢弃历史。背景与邻近前景的速度差超过每帧 0.125 像素时采用当前颜色，减少移动边缘的拖影。历史 RGB 还会限制在当前 3×3 邻域的各通道范围内。

有效累积量 `age` 从 1 起步，静止时上限为 8，移动越快上限越低，每帧移动 4 像素以上时上限为 2。当前帧权重为 `1 / age`。达到上限后会继续混合，因此不能把它视为固定帧数的滑动平均。

切换深度方向会清空历史。可通过 `inspect().invertedDepth` 核对方向，单独切换时 `lastReset` 为 `depth`。反向 Z 在原始深度上比较，取邻域最大值，以当前深度的 2% 作为容差。背景深度 0 只匹配背景，避免用 `1 - z` 时把极远表面舍入成同一深度。读回结果保持输入的深度方向。

深度阈值和速度判断是启发式的。视角快速接近物体时可能舍弃仍有用的历史。材质动画、反射、透明层、突变的照明和缺少可靠速度的几何可能变柔或残留拖影。相机静止时，抖动也可能改变虚拟纹理与阴影页请求。需要逐像素复现时固定游戏状态，调用 `reset()` 并采用相同的渲染次数，调试预览触发的重绘也计入次数。

## Agent 与排查

`@crystal/taa/agent` 是可选入口，依赖 `@crystal/agent`。不安装操作也可直接调用相同方法。用 `taaOperations(taa, "mirror.taa")` 为另一个视图设置独立前缀。

| 操作         | 权限    | 直接调用                    | 结果                                                                                     |
| ------------ | ------- | --------------------------- | ---------------------------------------------------------------------------------------- |
| `taa.stats`  | `read`  | `taa.inspect()`             | 分辨率、历史字节数、已编码帧数、重置后帧数、上次失效原因、有效性、抖动、预曝光和销毁状态 |
| `taa.sample` | `debug` | `await taa.readPixel(x, y)` | 已提交帧的坐标、帧号、线性 RGB、有效累积量和 3×3 最近深度                                |
| `taa.reset`  | `write` | `taa.reset()`               | 使该视图历史失效。操作返回更新后的元数据                                                 |

```ts
const agent = engine.connect(["read", "debug", "write"]);
await engine.pause();
await engine.render();
const state = await agent.invoke("taa.stats");
const pixel = await agent.invoke("taa.sample", { x: 12, y: 42 });
await agent.invoke("taa.reset");
```

采样坐标使用场景左上角为原点的整数渲染像素。应在提交后调用，可通过 `frame.afterSubmit` 安排。每次采样发起一次异步 GPU 读回，CPU 解码使用 `Float16Array`。没有有效历史时采样会失败。统计只反映命令编码状态，不等待 GPU，也不包含整个场景的颜色。若 `sinceReset` 持续增长而某像素 `age` 经常回到 1，应检查该处的遮挡变化、运动向量和重投影是否越界。

## 预算与验证

双缓冲历史每个像素保留两份 8 字节颜色和两份 4 字节深度，共 24 字节 VRAM。1024×640 需要 15 MiB，1920×1080 约 47.46 MiB。曝光与方向参数另占 RAM 和 VRAM 各 8 字节。按需检查一个像素时暂计 RAM 和 VRAM 各 12 字节。渲染器的运动输入与后处理的场景纹理由各自的包计费。

调整尺寸时先为新历史申请[共享预算](resources.md)。预算不足会抛出 `BudgetError`，旧分配仍在，历史失效。本帧可以让后处理直接读取原颜色。可退回原尺寸，或销毁历史并等待队列完成后重新创建。重置复用原分配，重复调用 `destroy()` 安全，待队列完成后才扣减已释放资源的占用。设备丢失后需随渲染器一同重建。

运行 `pnpm test:gpu`，在输出中查找 `TAA edge`。测试用真实渲染器绘制 64×64 HDR 斜边，记录 24 帧，并核对后处理后的显示像素。下面是 Chromium 在一台 NVIDIA Blackwell 设备上的结果。两列使用同一批抖动样本，数据是最后八帧所有像素红通道的绝对差之和，越低越好。

| 指标                       | 直接使用抖动后的单帧 | 时域累积 |
| -------------------------- | -------------------: | -------: |
| 相邻帧颜色变化             |               512.00 |    50.22 |
| 与首个完整八相位均值的偏差 |               376.00 |    45.12 |

这组数据只反映该斜边的稳定性和覆盖率误差，不能据此推断游戏帧率或其他设备的画质。测试还覆盖反向 Z 下深度为 2⁻²⁷、2⁻²⁸ 的前后两层、深度方向切换、移动物体、相近深度遮挡、移除遮挡物、相机平移与切镜、曝光变化、奇数尺寸、非法输入、预算不足、读回中销毁、双视图隔离和操作权限。

[千灯山的时域演示](../examples/momiji/README.md#可选时域抗锯齿)给出了正式场景的默认 4 倍 MSAA 与时域路径对照图、启动参数和复现步骤。
