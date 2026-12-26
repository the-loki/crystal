# 在 WebGPU 帧内绘制 3D 场景

`@crystal/renderer` 接收宿主的设备、命令编码器和单采样目标视图。宿主控制提交时机，可以继续在同一编码器上叠加 UI。下面的函数复用一次上传的网格和静态批次。

```ts
import { type Batch, type Frame, type MeshData, Renderer } from "@crystal/renderer";

function makeScene(
  device: GPUDevice,
  format: GPUTextureFormat,
  data: MeshData,
  model: Float32Array,
) {
  const renderer = new Renderer(device, format, { shadowSize: 2048 });
  const mesh = renderer.createMesh(data);
  const timber: Batch = {
    mesh,
    surface: "wood",
    revision: 0,
    instances: [{ model, tint: [0.36, 0.12, 0.046], roughness: 0.67 }],
  };

  return {
    draw(
      view: GPUTextureView,
      width: number,
      height: number,
      camera: Frame["camera"],
      time: number,
    ) {
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, view, {
        width,
        height,
        camera,
        time,
        batches: [timber],
        environment: { sunDirection: [0.6, 0.7, -0.3], shadowRadius: 22 },
      });
      device.queue.submit([encoder.finish()]);
    },
    readStats: () => renderer.readStats(),
    destroy: () => renderer.destroy(),
  };
}
```

同一个 `Renderer` 复用帧缓冲。**先提交上一帧，再编码下一帧**。多个独立视口若要在一次提交中使用不同相机，分别创建渲染器。建议目标格式使用 `rgba8unorm`、`bgra8unorm` 或它们的 sRGB 视图，传给构造器的格式须与目标视图一致。目标的尺寸使用物理像素。在这些 SDR 格式下，渲染器执行色调映射，sRGB 目标由硬件编码，普通 UNORM 目标由着色器编码。

以 `rgba16float` 为目标时，网格与天空输出线性 HDR，先乘以 `environment.exposure` 作为预曝光，再限制在半精度的 0 到 65504 内。使用[后处理](post.md)的 `hdr: true` 和 `post.sceneFormat` 可将色调映射推迟到辉光和颜色校正之后，UI 仍在最后绘制。

## 几何与批次

- `MeshData` 是三角形列表。`indices` 为 Uint32Array，`vertices` 为 Float32Array，每个顶点依次为位置 3、法线 3、UV 2、线性 RGBA 4。A 控制间接光遮蔽，1 表示无遮挡。当前路径绘制双面不透明表面。
- `model` 与 `camera.viewProjection` 是列主序的 16 元素 Float32Array，前者使用仿射变换。右手世界以 Y 为上，相机深度由近至远映射到 0 至 1。`camera.position` 是世界坐标，`time` 以秒计。
- 一个批次共用网格、表面类型和可选灯光贴图。实例的 `tint` 是线性 RGB 乘数，`roughness` 和 `metallic` 是 0 到 1 的标量，`emissive` 按底色倍数加光。
- 省略 `revision` 每帧重新上传。静态批次应保持同一对象、非空批次顺序和版本，改动实例时递增版本。即便跳过上传，GPU 仍按当帧相机重新剔除。超出单个存储绑定或调度上限时须拆批。
- `mesh.destroy()` 释放单个网格。`renderer.destroy()` 一并释放余下网格、批次缓冲和内部目标，两者均可重复调用。设备、目标视图和外部灯光贴图由宿主维护。设备丢失后应重建渲染器和网格。

## 可见性与统计

渲染图先清空间接参数的实例数字段，每 64 个实例分配一个工作组。计算着色器把六个裁面变换到局部空间，保守测试局部包围盒，分别压紧相机与太阳的可见 ID。两次绘制各读一个 20 字节的 `drawIndexedIndirect` 记录。画外物体也可以投影。默认只做视锥剔除，遮挡关系由深度测试处理。每个非空批次仍需 CPU 编码命令。

常规绘制无需读回。提交后按需调用 `await renderer.readStats()`。

| 字段              | 含义                                                             |
| ----------------- | ---------------------------------------------------------------- |
| `instances`       | 输入实例总数                                                     |
| `batches`         | 非空批次数                                                       |
| `visible`         | GPU 写入相机间接参数的实例总数，保守测试可能留下实际被遮住的实例 |
| `visibleByBatch`  | 按原始批次顺序读取的相机实例数，空批次为 0                       |
| `occluded`        | 视锥内被分层深度测试剔除的实例总数                               |
| `occludedByBatch` | 按原始批次顺序统计的遮挡剔除数，空批次和遮挡物自身为 0           |
| `occlusionLevels` | 本帧实际生成的深度层数，未运行时为 0                             |
| `uploadedBytes`   | 此帧写入实例与历史变换缓冲的字节数，不含网格、常量和间接参数     |

## 分层深度遮挡剔除

大块墙体、山脊等不透明几何遮住大量小物体时，可开启层级深度测试。把合适的遮挡物单独分批，其余批次自动成为待测对象。

```ts
const renderer = new Renderer(device, format, { occlusion: true, memory });
const wall = { mesh: wallMesh, instances: walls, occluder: true, revision: 0 };
renderer.render(encoder, target, { ...frame, batches: [wall, trees, props] });
device.queue.submit([encoder.finish()]);

const stats = await renderer.readStats();
const outside = stats.instances - stats.visible - stats.occluded;
```

- 第一个计算通道将遮挡物按当帧视锥剔除，间接绘制到主深度附件。使用和前向绘制相同的顶点变换、分辨率、抖动及采样数。支持单采样和 4 倍 MSAA。
- GPU 读取每个 2×2 像素区域的最远深度，包括全部 MSAA 样本，逐级取最大值到 1×1。奇数尺寸的尾行和尾列也参与归约。未覆盖的采样点深度为 1，会阻止误剔除。
- 其余实例先做视锥测试，再投影局部包围盒八角并向外扩一像素。根据投影大小选择层级，检查覆盖的所有格子。只有包围盒最近深度比每格最远深度都大 0.0001 以上才剔除。跨近裁面、碰到屏幕边界或深度不确定的实例继续绘制。
- 遮挡只影响相机的间接绘制计数。太阳方向单独剔除，隐藏的物体仍可投影。前向通道清空主深度并重新绘制所有保留的实例，包括遮挡物。启用运动向量时，导出的深度覆盖最终可见表面。
- 每帧重建层级，转向、开门和移走遮挡物无需等待旧深度失效。移动静态批次时仍须递增 `revision` 或省略版本。带 `clipPlane` 的帧、没有有效遮挡物或没有候选的帧跳过遮挡测试。自定义材质可能丢弃片元，`surface: "custom"` 批次只作为候选。
- 构造器选项默认关闭。已启用时，可在帧上设 `occlusion: false` 暂停并回收金字塔，同视角做图像与性能对照。遮挡物需要额外绘制一次，遮挡稀少或顶点成本高时可能变慢。常规路径不读回 GPU，工具按需调用 `readStats()`。

## 单采样深度与运动向量

```ts
const post = new PostProcessor(device, format, { hdr: true, memory });
const renderer = new Renderer(device, post.sceneFormat, { motion: true, memory });

function draw(frame, target, jitter, cameraCut) {
  const encoder = device.createCommandEncoder();
  renderer.render(encoder, post.source(frame.width, frame.height), {
    ...frame,
    msaa: false,
    jitter,
    resetHistory: cameraCut,
  });
  const color = post.sourceTexture();
  const { depth, motion, jitter: applied, reset, preExposure } = renderer.temporalInputs();
  inspectScene(encoder, { color, depth, motion, jitter: applied, reset, preExposure });
  post.render(encoder, target, { antialias: true });
  drawUI(encoder, target);
  device.queue.submit([encoder.finish()]);
}
```

这里的 `inspectScene` 为宿主可选的采样或复制操作。启用 `motion` 时，前向通道同时写颜色、深度和速度。省略 `msaa` 时自动单采样，显式开启 MSAA 会抛错。单独使用速度缓冲也可配合 SDR 目标。要准备[原生时域超分](temporal.md)所需的线性颜色，请使用 HDR 场景。浏览器仅提供 WebGPU 纹理。

| 输出          | 数据含义                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------- |
| `depth`       | `depth32float`，近面 0，远面及天空 1，保留此帧实际投影的设备深度。                          |
| `motion`      | `rg16float`，当前可见表面投向前帧的位置减去当前位置，以渲染像素为单位，右和下为正，不扩张。 |
| `jitter`      | 施加在当前投影上的渲染像素偏移，向右向下为正，每轴在 −0.5 至 0.5 内，默认零。               |
| `preExposure` | 正值，取自 `environment.exposure`，默认 1。                                                 |
| `reset`       | 首帧、渲染尺寸变化或显式 `resetHistory: true` 时为真，对应的运动向量全为零。                |

传入未抖动的 `camera.viewProjection`。渲染器让剔除、光源瓦片、颜色和深度使用同一投影。速度由前帧未抖动的相机和模型矩阵计算，扣除当前抖动。天空按无限远方向处理透视相机旋转，平移时保持静止。正交天空、前帧投影在相机后方的像素以及找不到历史的实例都输出零向量。覆盖不透明刚体和仿射实例变换，未跟踪骨骼变形、程序材质动画、粒子、透明度或遮挡历史。

- 默认按同一网格下的实例对象身份匹配。若每帧重建实例对象，可提供同网格内唯一的 `motionId`，使用字符串或安全整数。批次拆分、换序和空批次不会改变匹配。更换网格或缺席一帧会使该实例的历史失效。不要把刚移除实体的 ID 立即给另一个实体复用。修改实例或标识时仍应递增批次版本。
- 切镜、跳帧或放弃已录制的命令后，在下一帧设置 `resetHistory: true`。每个视图使用独立的渲染器。仅在 `render` 成功返回后读取 `temporalInputs()`，编码失败时保留上次成功的历史。
- 两张纹理与场景等大，可绑定采样或复制。它们归渲染器所有，下一帧会覆盖内容，改变尺寸或卸载会销毁旧纹理。纹理用作后续通道输入时，应在提交前完成相关编码。

## 光照与材质

常规路径的 `msaa` 和 `shadows` 默认开启，分别控制 4 倍多重采样和单张平行光深度图。关闭阴影会裁掉阴影绘制，深度图保留用于再次开启。`environment` 可覆盖以下参数。

| 参数                                         | 调整方式                                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `sunDirection`、`sunColor`                   | 世界空间中从物体指向太阳的非零方向与线性辐射颜色。直接光采用 GGX、Smith 遮蔽与 Schlick 菲涅耳近似。                                             |
| `shadowCenter`、`shadowRadius`、`shadowBias` | 光源正交投影中心、半宽和归一化深度偏差。默认半宽 30，偏差 0.00035。出现自阴影条纹时先缩小覆盖范围，再小幅增加偏差。偏差过大会让阴影与物体分离。 |
| `ambient`、`skyTop`、`skyHorizon`            | 半球漫反射、天空顶部和地平线的线性颜色。环境镜面反射使用解析天空近似。                                                                          |
| `fogColor`、`fogDensity`、`exposure`         | 距离雾的线性颜色、密度与全局曝光乘数。雾密度设为 0 可禁用。                                                                                     |

`Batch.lightmap` 接受支持过滤的二维纹理视图，使用 UV0 提供额外的烘焙漫反射辐照度。先扣除烘焙中重复计算的直接光，避免同一盏灯重复照明。灯光贴图和天空近似不会随场景变化重新求解多次反弹。

`surface` 默认 `solid`。可选 `wood`、`stone`、`tile`、`foliage`、`metal` 和 `water`。水面随时间改变法线，反射来自解析环境。选择 `custom` 时执行构造器提供的受信 WGSL 代码段。

```ts
const renderer = new Renderer(device, format, {
  surfaceWGSL: `
    let pulse = 0.6 + 0.4 * sin(time * 2.0 + f.uv.y * 6.283185);
    s.emission = s.albedo * pulse;
  `,
});
```

可读取 `f.world`、`f.normal`、`f.uv`、`f.color` 和 `time`，修改 `s.albedo`、`s.normal`、`s.roughness`、`s.metallic`、`s.emission` 和 `s.occlusion`。插槽属于片元材质求值，法线应归一化。它不改变顶点、剔除包围盒或投影轮廓。编译错误由 WebGPU 的验证错误范围报告。

## 验证

`packages/renderer/test/browser.ts` 导出 `checkRenderer(device)`。在浏览器的真实 WebGPU 设备上，它读取离屏像素与间接计数，覆盖 8,193 实例单批次、画外投影、版本缓存、全剔除、空批次、抗锯齿、输出格式、灯光贴图、程序表面、生命周期和验证错误。运动测试另行读取深度和双通道速度，验证透视相机、抖动、遮挡、批次换序、切镜与预算失败恢复。遮挡测试对照开关前后的像素、间接计数和投影，覆盖 4,097 个隐藏实例、相机转向、移除遮挡物、近裁面、亚像素缝隙、奇数尺寸与预算恢复。每次读回都等待 GPU，测试耗时不代表正常渲染帧率。

## 多视角和纹理

同一个 `GPUDevice` 上的渲染器可借用已上传的网格。销毁原网格或创建它的渲染器后，所有视角都会拒绝再次绘制该网格。借用者不会释放它。不同视角各自持有相机缓冲、剔除结果、阴影和深度资源。

- `frame.clipPlane = [a,b,c,d]` 在颜色通道中保留满足 `ax + by + cz + d ≥ 0` 的世界空间片元。例如倒影视角用 `[0,1,0,0]` 排除水面以下几何。阴影通道仍保留全部投影物体。
- `batch.albedoMap` 接收可过滤的二维视图，按 UV0 采样 RGB，并乘以顶点色和实例色。贴图应解码为线性颜色。普通美术色彩贴图可使用 sRGB 纹理格式，数据贴图保留线性格式。底色贴图和 `lightmap` 可同时使用。
- `RendererOptions.sky` 接收可共享的 `Sky`。由宿主在绘制前更新并负责销毁。其 `wgsl` 定义 `fn skyRadiance(d: vec3f) -> vec3f` 返回线性背景辐亮度，`entries` 在独立天空管线的组 0 从绑定 2 起提供资源，`check()` 可验证是否已完成更新。详见[大气散射与体积云](sky.md)。
- `RendererOptions.skyWGSL` 是函数体，接收单位世界方向 `direction` 和默认天空辐亮度 `sky`，返回线性 `vec3f`。统一使用场景的曝光及色调映射。只允许载入可信的本地着色器源码。

## 共享资源预算

通过 `new Renderer(device, format, { memory: engine.resources })` 接入[共享预算](resources.md)。省略 `memory` 时保持原有调用方式。帧常量、阴影深度、两张默认材质图、网格、实例与间接参数、主深度和 MSAA 目标均在分配前预留容量。读回时为映射缓冲同时预留 RAM 和 VRAM。共享网格只在创建它的渲染器计费，外部目标和传入的贴图由宿主登记。这里估算载荷，不含驱动对齐或浏览器内部副本。

版本缓存用弱引用识别批次，实例列表和用户贴图无需交给缓存长期持有。静态批次上传后立即归还打包暂存。动态批次复用暂存，实例数不超过容量四分之一并持续 30 帧时尝试缩容。若剩余预算无法同时容纳新旧缓冲，该轮保留旧缓冲。空批次不占绘制槽位，多余的槽位当帧释放。

启用 `occlusion` 后，每个非空批次的间接参数缓冲增加 4 字节计数。实际运行时复用主深度，分配 8 字节画面尺寸常量和一张 `r32float` 金字塔，首层为宽高各除以二并向上取整，后续各层边长减半向下取整，最小为 1。64×64 目标的金字塔与常量共 5468 字节 VRAM。按需统计时每个非空批次读回 8 字节。预算不足可将帧的 `occlusion` 设为 `false` 重新编码。

启用 `motion` 后，单采样深度与速度每像素合计占 8 字节 VRAM，帧常量在 RAM 和 VRAM 中各增加 80 字节。每个批次按实例容量额外计入每实例 64 字节 VRAM。相机与有效实例的快照按每个矩阵 64 字节计入 RAM，动态更新期间需要同时容纳前后两份快照。静态版本稳定且历史变换已与当前帧一致时复用快照与 GPU 缓冲。预算未估算 JavaScript 索引表开销。关闭该选项时无需速度附件和历史缓冲。

尺寸或容量切换期间要为新旧资源同时留出额度。分配失败会抛出 `BudgetError`，宿主可降低分辨率、实例数或关闭 MSAA 后重新编码。已销毁的 GPU 对象仍计入 `pending`，直到队列完成。最后提交后销毁渲染器并等待 `device.queue.onSubmittedWorkDone()`，可核对预算是否回到创建前的水平。

## 材质扩展

`RendererOptions.material` 可以注入 `{code, layout, group}`。模块提供只供受信应用构建的 WGSL 声明和函数，使用 `@group(3)`，并自行管理其 GPU 资源。`Batch.materialGroup` 可在保持布局和着色器一致时切换绑定。普通渲染器省去此组。[虚拟纹理](virtual-texture.md)是一个完整接入示例。应用不得直接执行远程输入提供的着色器。

## 阴影扩展

自定义 `ShadowPass` 可提供 `abort()`，在[受管提交](engine.md#一帧的约束)同步中止时撤销对未提交阴影页的缓存标记。渲染器也会丢弃对应的运动历史。颜色和深度附件视图在尺寸与采样方式不变时复用。

默认使用 `shadowSize` 指定的单张深度图。可通过 `RendererOptions.shadow` 接入[定向光虚拟阴影贴图](shadows.md)。自定义实现会替代默认深度分配，渲染器包自身不依赖虚拟页表。

`ShadowMap.wgsl` 为网格着色器提供 `shadowPosition(pos: vec4f) -> vec4f` 和 `filterShadow(uv: vec2f, depth: f32) -> f32`。使用第 1 个绑定组（`@group(1)`）。`create(device, memory)` 创建 `ShadowPass`，其中 `layout` 和 `group` 用于颜色采样，可选的 `casterLayout` 用于深度绘制。绑定组 0、2 和 3 分别留给实例、材质贴图和材质扩展。

`record` 接收当前光源矩阵、相机位置、批次、网格局部包围盒和 `draw`。包围盒按中心 XYZ、填充、半长 XYZ、填充排列。调用 `draw(depthView, projectionGroup, dynamicOffset)` 会清空单采样的 `depth32float` 目标并发出经 GPU 剔除的间接绘制。可选 `capture` 在颜色完成后编码反馈，`destroy` 随渲染器一起调用。自定义着色器和扩展须来自可信代码。

## 局部光源扩展

`RendererOptions.lights` 接入可选的 [Forward+ 光照](lights.md)。它与单张阴影、虚拟阴影、灯光贴图及自定义材质均可组合。渲染图先执行实例剔除和瓦片光源计算，在定向光阴影及颜色绘制前完成列表写入。

`LocalLights.create(device, memory)` 返回 `LightPass`。`layout` 在绑定组 2 的贴图与采样器之后声明额外布局，从绑定 3 开始。`record(encoder, frame)` 编码计算并返回对应的绑定项数组。资源不变时复用数组，资源替换时返回新数组以刷新绑定组缓存。`wgsl` 定义 `localLights(f: Fragment, s: Surface, v: vec3f, f0: vec3f, nv: f32) -> vec3f`，返回额外的线性辐亮度。`destroy()` 在渲染器卸载时调用。

## 当前帧的屏幕空间输入

需要从深度重建位置时，在构造渲染器时传入 `sampleDepth: true`。自带运动向量的路径已经保留深度。默认路径在最后一次使用后丢弃深度，不为未启用的效果保存附件。

```ts
const renderer = new Renderer(device, "rgba16float", { sampleDepth: true });
renderer.render(encoder, colorView, view);
const inputs = renderer.screenInputs();
```

`inputs.depth` 是当前前向通道的深度纹理，`depth.sampleCount` 为 1 或 4。单采样用 WGSL 的 `texture_depth_2d`，四倍 MSAA 用 `texture_depth_multisampled_2d`。相机矩阵来自本帧实际投影，已含时域抖动。`@crystal/geometry` 提供 `invert(matrix)`，可以和 `transformPoint` 配合，将投影空间的 x、y 和 WebGPU 深度还原为世界坐标。矩阵和 GPU 对象均为借用对象，只能在本帧提交前读取，禁止销毁和改写。未记录、已取消的受管帧、已销毁的渲染器或未保留深度时会拒绝访问。

可选的 `lights` 和 `shadow` 分别提供 WGSL 与匹配的绑定项。前者在绑定组 0 占用 3 至 5，可用 `tileOffset(pixel)`、`tileCount(offset)` 和 `tileLamp(offset, index)` 遍历 [Forward+](lights.md) 已剔除的光源。后者在组 1 提供 `sunVisibility(uv, depth)`，由调用方用 `lightProjection` 投影，限制在有效范围，并应用 `shadowBias`。常规阴影和[虚拟阴影](shadows.md)共用该入口。虚拟阴影只读当前驻留页，可退到祖先页，不能写入反馈。未启用光源、未绘制阴影或插件没有暴露读接口时，相应字段缺省。

## 在场景通道内补绘

`Frame.overlay(pass, projectedFrame)` 在天空绘制完成后、结束前向通道前同步执行。传入相机已应用本帧的投影抖动。[烟花示例](effects.md#烟花与拖尾)在此处使用场景深度测试，让火花参与 HDR 辉光和镜面反射。没有启用时不会创建额外附件。

回调自行绑定管线和资源，并匹配附件的格式、采样数与深度类型。它不能结束通道或提交编码器。需要运动向量的场景还要匹配第二个颜色目标。回调抛出异常时渲染器关闭通道并向调用方传播异常，由宿主放弃该帧。
