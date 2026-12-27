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

- `MeshData` 是三角形列表。`indices` 为 Uint32Array，`vertices` 为 Float32Array，每个顶点依次为位置 3、法线 3、UV 2、线性 RGBA 4。A 控制间接光遮蔽，1 表示无遮挡。当前路径支持双面不透明表面、二值裁切和有序半透明。
- `model` 与 `camera.viewProjection` 是列主序的 16 元素 Float32Array，前者使用仿射变换。右手世界以 Y 为上，主视图深度由近至远从 1 降至 0。`camera.position` 是世界坐标，`time` 以秒计。
- 一个批次共用网格、表面类型和可选灯光贴图。实例的 `tint` 是线性 RGB 乘数，`roughness` 和 `metallic` 是 0 到 1 的标量，`emissive` 按底色倍数加光。
- 为动态标线、时钟或机械开度传值时，用实例上的 `parameter`。WGSL 自定义表面通过 `f.parameter` 读取这个有限的单精度数，默认为 0。它占用原 96 字节记录的最后 4 字节，局部反射探针不会拿它给物体加光。修改静态实例后要同步更新批次 `revision`。同一帧中所有实例共用的值仍放在 `frame.surfaceParams`。
- 省略 `revision` 每帧重新上传。静态批次应保持同一对象、非空批次顺序和版本，改动实例时递增版本。即便跳过上传，GPU 仍按当帧相机重新剔除。超出单个存储绑定或调度上限时须拆批。
- `mesh.destroy()` 释放单个网格。`renderer.destroy()` 一并释放余下网格、批次缓冲和内部目标，两者均可重复调用。设备、目标视图和外部灯光贴图由宿主维护。设备丢失后应重建渲染器和网格。

### 动态网格

`renderer.createDynamicMesh(data)` 适合拓扑固定、顶点会改变的几何。调用 `mesh.write(vertices, tangents?)` 上传相同长度的顶点数组，初始数据含切线时必须一并提供切线。索引和顶点透明度保持不变。网格会自动更新局部包围盒和 `mesh.revision`，与实例数据的 `batch.revision` 独立。

`renderer.createDynamicMesh(data, "storage")` 为可信计算着色器开放可写的 `mesh.vertex` 与可选的 `mesh.extra` 缓冲。后者每顶点为切线 XYZW 加独立透明度。以独立计算通道写入数据，再用 `mesh.invalidate(min, max)` 提交保守局部包围盒，确保后续绘制和阴影能感知本次变形。两种模式都由网格负责释放缓冲。参见[CPU 与 GPU 蒙皮](animation.md#选择蒙皮后端)。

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

## 反向 Z

`Renderer` 和 `SceneView` 统一使用反向 Z。`camera`、`perspective` 和 `orthographic` 把近裁面映射到 1，远裁面映射到 0。透视相机近裁面贴近驾驶舱、远裁面仍需显示山城时，浮点深度能区分远处相邻的窗框与灯箱。

```ts
const view = new SceneView(device, format);
const eye = camera({
  position: [0, 1.4, -3],
  target: [0, 1.3, 5],
  aspect: width / height,
  near: 0.076,
  far: 3950,
});
```

大世界中，`@crystal/geometry` 的 `camera()` 会带上 `eyeDepth`，值为透视投影矩阵的第 14 号元素（从 0 编号）。GPU 先从模型平移中减去相机位置，再加上局部顶点的旋转、缩放结果。这样可避免把毫米级细节直接加在数万米的世界坐标上。当前帧绘制、视锥、层级深度测试和[虚拟几何](virtual-geometry.md)的页面筛选使用同一约定，运动向量还会按前一帧的相机位置单独计算。不会改写世界坐标或移动物理原点。

手写正交或自定义投影时省略 `eyeDepth`，沿用完整矩阵。仅在相机原点映射到 `[0, 0, eyeDepth, 0]` 时提供该字段，值必须能表示为有限的正单精度数。若由透视相机派生正交视图，应移除旧值。相机与模型的平移仍按单精度上传，极大坐标下的独立物体相对位移仍受精度限制。近景网格应保留局部原点。

手写 `camera.viewProjection` 也须满足这个约定，渲染器不会转换矩阵。主深度使用 `depth32float`，包括 4 倍 MSAA。深度清除为 0，不透明片元用 `greater` 比较，天空落在 0。太阳阴影也使用反向正射投影。自定义通道从 `screenInputs()` 或 `temporalInputs()` 取得的设备深度可直接参与逆投影。两个完全重合的面仍应在建模时处理。

[WebGPU 示例](https://webgpu.github.io/webgpu-samples/samples/reversedZ/)展示同一场景的正反向深度，[精度分析](https://developer.nvidia.com/blog/visualizing-depth-precision/)给出浮点深度和透视映射的关系。可运行[风切海岸](../examples/saltline/README.md)检查远处的窗框与灯箱。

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
- GPU 读取每个 2×2 像素区域的最远深度，包括全部 MSAA 样本，逐级取最小值到 1×1。奇数尺寸的尾行和尾列也参与归约。未覆盖的采样点保留远面深度，会阻止误剔除。
- 其余实例先做视锥测试，再投影局部包围盒八角并向外扩一像素。根据投影大小选择层级，检查覆盖的所有格子。只有包围盒最近点落在每格最远点之后才剔除。剔除条件为 `nearest < farthest * (1 - 0.0001)`。跨近裁面、碰到屏幕边界或深度不确定的实例继续绘制。
- 遮挡只影响相机的间接绘制计数。太阳方向单独剔除，隐藏的物体仍可投影。前向通道清空主深度并重新绘制所有保留的实例，包括遮挡物。启用运动向量时，导出的深度覆盖最终可见表面。
- 每帧重建层级，转向、开门和移走遮挡物无需等待旧深度失效。移动静态批次时仍须递增 `revision` 或省略版本。带 `clipPlane` 的帧、没有有效遮挡物或没有候选的帧跳过遮挡测试。自定义表面或裁切材质可能丢弃片元，`surface: "custom"` 和启用裁切的批次只作为候选。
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
| `depth`       | `depth32float`，保留设备深度。近面 1、远面和天空 0。                                        |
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

## PBR 表面贴图

把一组贴图和常量交给 `renderer.createMaterial`，再将返回值作为 `Batch.pbr` 或 [drawable](spatial.md) 的 `pbr`。底色继续使用 `Batch.albedoMap`。下面的纹理变量都是同一设备上的二维可过滤视图。

```ts
const leaf = renderer.createMaterial({
  normalMap,
  normalScale: 0.65,
  ormMap,
  occlusionStrength: 0.8,
  emissiveMap,
  emission: [0.2, 0.12, 0.03],
  opacity: 1,
  alphaCutoff: 0.5,
});

const batch = {
  mesh,
  albedoMap,
  pbr: leaf,
  instances: [{ model, roughness: 0.8, metallic: 0 }],
};
```

贴图按 UV0 采样，使用线性过滤与边缘钳制。颜色视图用 `rgba8unorm-srgb` 等 sRGB 格式，让硬件在线性空间中插值。数据视图用 `rgba8unorm` 等线性格式。通道约定与 [glTF 金属粗糙度材质](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#metallic-roughness-material)相容。

| 字段           | 颜色空间与通道    | 计算                                                                                                         |
| -------------- | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `albedoMap`    | sRGB 颜色，线性 A | RGB 乘顶点色和实例色，A 可参与裁切                                                                           |
| `normalMap`    | 线性 RGB          | 切线空间法线，解码至 −1 到 1。X、Y 乘以 `normalScale`，默认 1，0 表示关闭                                    |
| `ormMap`       | 线性 R、G、B      | R 是环境遮蔽。G、B 分别乘以实例的粗糙度、金属度。若需原样显示两通道，把实例的两个系数都设为 1                |
| `occlusionMap` | 线性 R            | 覆盖 ORM 的 R。以 `occlusionStrength` 从 1 插值到遮蔽值，再乘顶点遮蔽。只影响间接光。强度范围 0 至 1，默认 1 |
| `emissiveMap`  | sRGB 颜色         | 解码后乘独立的线性 RGB 常量 `emission`。有图时默认白，无图时默认黑。结果与实例的底色自发光相加，可超过 1     |
| `maskMap`      | 线性 R            | 额外的裁切遮罩，未提供时按 1 计算                                                                            |

### 法线与裁切

可在 `MeshData` 中提供 `tangents: Float32Array`，每个顶点写入切线 XYZ 和手性 ±1。变换包含镜像时会修正手性。没有切线时按片元位置和 UV 的屏幕导数重建切线空间，退化 UV 回退到几何法线。导数法在 UV 接缝和平滑法线附近可能与建模工具烘焙的切线基不同，优先随模型导出切线。法线图使用正 Y 约定，反向绿色通道的贴图应在导入前转换。

`MeshData.vertexAlpha` 是可选的独立 Float32Array，每个顶点一个 0 至 1 的透明度，原顶点颜色的 A 仍是环境遮蔽。设置 `alphaCutoff` 可启用二值裁切，传了 `maskMap` 时默认阈值为 0.5。覆盖值等于底色 A、顶点透明度、`opacity` 和遮罩 R 的乘积，各项缺省为 1。低于阈值的片元不写入颜色、深度、运动向量或阴影，等于阈值时保留。二值裁切适合树叶和栏杆。

### 玻璃和清漆

为批次设置 `transparent: true`，再用 `renderer.createMaterial({ opacity: 0.45 })` 控制玻璃透光量。常规不透明批次仍忽略连续透明度。透明批次先做深度测试，在不透明表面和天空之后、叠加绘制之前按提交顺序进行直通 Alpha 混合。请按由远及近排列批次及实例，需要交错排序的几何应自行拆分。普通索引网格的透明实例在 GPU 视锥和分层深度剔除后仍保持提交次序。对于自行生成三角形顺序的间接网格，后续展开顺序由网格提供者负责。透明表面不写深度、运动向量和屏幕空间的表面附件，也不投射阴影或充当 Hi-Z 遮挡体。屏幕空间雾、遮蔽和反射仍使用下层深度，交叠玻璃没有折射和逐像素排序。建议在 HDR 线性目标上混合。

`renderer.createMaterial({ coat: 1, coatRoughness: 0.15 })` 给车漆、上光木材等增加第二层 GGX 反射。清漆权重缺省为 0，粗糙度缺省为 0.1，两者的输入范围都是 0 到 1。参考 [Khronos 清漆分层模型](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_clearcoat)，按视角 Fresnel 衰减底层光照及自发光，两个反射层共享材质法线，分别处理太阳光、局部光和环境光。自定义表面可写 `s.opacity`、`s.coat`、`s.coatRoughness`。

普通阴影和[虚拟阴影](shadows.md)使用相同的裁切条件。屏幕与阴影的采样位置和 mip 等级可能不同。裁切材质不担任层级深度的遮挡物，仍可作为被遮挡候选。若原地修改底色 A 或遮罩像素，调用 `leaf.invalidateMask()` 让虚拟阴影重绘。更换 `batch.albedoMap` 视图或 `batch.pbr` 对象可自动检测。自定义 WGSL 内的任意 `discard` 不会自动复制到投影阶段。

透明实例的可见性按每 32 个原始位置压成一个位图。每个工作组处理至多 256 个实例，只有一个工作组时可直接按位图的前缀计数写入紧凑列表。较大的批次将位图暂存于该批次未使用的阴影槽位，在同一计算通道内再调度一次，每 4,096 个实例按前面已通过的数量确定写入偏移。这样无需额外的常驻缓冲，也不会让 GPU 线程完成的先后次序改变玻璃或喷雾的混合结果。只有一个实例的批次沿用普通剔除。

运行 `pnpm test:gpu` 中的 `transparentOrder`，对照 CPU 逐层合成颜色，覆盖普通剔除、分层深度、首尾不满的位图与跨多个工作组的稀疏批次。测试范围从 1 至 16,387 个实例。

### 同一渲染器使用多种表面

贴图先写入 `s`，随后执行内置或自定义表面逻辑。内置金属、水面等程序材质会进一步调整粗糙度或法线。只需展示贴图时用默认 `solid`。多个 `custom` 表面可设置 `variant`，它是 0 到 65535 之间的整数，可用 `materialVariant()` 在受信 WGSL 中切换逻辑，未指定时为 0。

```ts
const renderer = new Renderer(device, "rgba16float", {
  memory,
  surfaceWGSL: `
    if (materialVariant() == 1u) {
      s.emission *= 0.7 + 0.3 * sin(time * 2.0);
    } else if (materialVariant() == 2u) {
      s.roughness *= 0.7;
    }
  `,
});
const lamp = renderer.createMaterial({ variant: 1, emission: [4, 1, 0.1], emissiveMap });
const brass = renderer.createMaterial({ variant: 2, ormMap });
```

将相应批次设为 `surface: "custom"`，并传入 `pbr: lamp` 或 `pbr: brass`。表面逻辑应由宿主提供，模型文件只描述数据。PBR 使用绑定组 2 的槽位 8 至 13，可与组 3 的[虚拟纹理](virtual-texture.md)、局部灯光、灯光贴图和运动向量组合。

同一个材质对象、灯光贴图和底色视图组合可重复使用绑定缓存。不同视角可在同一设备借用材质。材质的贴图选择和参数在创建时固定，改用其他参数时创建替代材质。每个材质的 GPU 常量占 48 字节。网格含切线或独立透明度时额外占每顶点 20 字节。没有 `pbr` 的批次沿用常规管线，依然只需原有两张默认纹理。

外部贴图由宿主维护和计费。最后一次使用的命令提交后可调用 `leaf.destroy()`。销毁创建材质的渲染器也会释放仍在使用的材质常量，之后其他视角不能再借用。通过 [GLB](gltf.md) 创建的材质和贴图随模型销毁。

## 验证

`packages/render/renderer/test/browser.ts` 导出 `checkRenderer(device)`。在浏览器的真实 WebGPU 设备上，它读取离屏像素与间接计数，覆盖 8,193 实例单批次、画外投影、版本缓存、全剔除、空批次、抗锯齿、输出格式、灯光贴图、程序表面、生命周期和验证错误。运动测试另行读取深度和双通道速度，验证透视相机、抖动、遮挡、批次换序、切镜与预算失败恢复。遮挡测试对照开关前后的像素、间接计数和投影，覆盖 4,097 个隐藏实例、相机转向、移除遮挡物、近裁面、亚像素缝隙、奇数尺寸与预算恢复。每次读回都等待 GPU，测试耗时不代表正常渲染帧率。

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

启用 `motion` 后，单采样深度与速度每像素合计占 8 字节 VRAM，帧常量在 RAM 和 VRAM 中各增加 96 字节。每个批次按实例容量额外计入每实例 64 字节 VRAM。快照按每个相机 80 字节和每个有效实例 64 字节计入 RAM，动态更新期间需要同时容纳前后两份快照。静态版本稳定且历史变换已与当前帧一致时复用快照与 GPU 缓冲。预算未估算 JavaScript 索引表开销。关闭该选项时无需速度附件和历史缓冲。

尺寸或容量切换期间要为新旧资源同时留出额度。分配失败会抛出 `BudgetError`，宿主可降低分辨率、实例数或关闭 MSAA 后重新编码。已销毁的 GPU 对象仍计入 `pending`，直到队列完成。最后提交后销毁渲染器并等待 `device.queue.onSubmittedWorkDone()`，可核对预算是否回到创建前的水平。

## 材质扩展

`RendererOptions.material` 可以注入 `{code, layout, group}`。模块提供只供受信应用构建的 WGSL 声明和函数，使用 `@group(3)`，并自行管理其 GPU 资源。`Batch.materialGroup` 可在保持布局和着色器一致时切换绑定。普通渲染器省去此组。[虚拟纹理](virtual-texture.md)是一个完整接入示例。应用不得直接执行远程输入提供的着色器。

## 阴影扩展

自定义 `ShadowPass` 可提供 `abort()`，在[受管提交](engine.md#一帧的约束)同步中止时撤销对未提交阴影页的缓存标记。渲染器也会丢弃对应的运动历史。颜色和深度附件视图在尺寸与采样方式不变时复用。

默认使用 `shadowSize` 指定的单张深度图。太阳正交投影沿 `sunDirection` 指向光源的一侧为近面 1，中心为 0.5，背光一侧的远面为 0。光源投影的横纵平移向最近的阴影纹素对齐，减少跟拍时静态阴影边缘的抖动。深度平移保持连续。自定义阴影可以通过 `ShadowPass.alignProjection(light)` 对齐投影矩阵，所有顶点和屏幕效果读取同一结果。仅当环境未设置偏移时才使用插件的 `defaultBias`。可通过 `RendererOptions.shadow` 接入[定向光虚拟阴影贴图](shadows.md)。自定义实现会替代默认深度分配，渲染器包自身不依赖虚拟页表。

`Batch.castShadow = false` 让可见几何只接收阴影。`Batch.shadowOnly = true` 让投影代理只参加阳光深度绘制，不写相机颜色、深度或遮挡物层。禁用阴影、关闭该代理投影或标记透明时跳过代理。

`ShadowMap.wgsl` 为网格着色器提供 `shadowPosition(pos: vec4f) -> vec4f` 和 `filterShadow(uv: vec2f, depth: f32) -> f32`。设置 `ShadowMap.receiverNormal = true` 时，`filterShadow` 还接收第三个参数 `worldNormal: vec3f`。使用第 1 个绑定组（`@group(1)`）。`create(device, memory)` 创建 `ShadowPass`，其中 `layout` 和 `group` 用于颜色采样，可选的 `casterLayout` 用于深度绘制。绑定组 0、2 和 3 分别留给实例、材质贴图和材质扩展。

`record` 接收当前光源矩阵、相机位置、批次、网格局部包围盒和 `draw`。包围盒按中心 XYZ、填充、半长 XYZ、填充排列。调用 `draw(depthView, projectionGroup, dynamicOffset)` 把单采样的 `depth32float` 目标清为 0，按 `greater` 保留离光源最近的投影面。可选的第四个参数 `include(batch)` 在绘制前排除无关投影批次。自定义 `shadowPosition` 在变换 XY 时应保留光源的 ZW。比较采样器使用 `greater-equal`，接收点深度大于或等于贴图值时可见。网格通道将包含斜率系数的偏移加到深度上，再传给 `filterShadow`。正偏移使接收点靠近光源。可选 `capture` 在颜色完成后编码反馈，`destroy` 随渲染器一起调用。自定义着色器和扩展须来自可信代码。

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

可选的 `lights` 和 `shadow` 分别提供 WGSL 与匹配的绑定项。前者在绑定组 0 占用 3 至 5，可用 `tileOffset(pixel)`、`tileCount(offset)` 和 `tileLamp(offset, index)` 遍历 [Forward+](lights.md) 已剔除的光源。后者在组 1 提供 `sunVisibility(uv, depth)`，由调用方用 `lightProjection` 投影并检查裁剪范围。光源深度在近面为 1、远面为 0，传入 `z + shadowBias`，投影范围外视为受光。常规阴影和[虚拟阴影](shadows.md)共用该入口。虚拟阴影只读当前驻留页，可退到祖先页，不能写入反馈。未启用光源、未绘制阴影或插件没有暴露读接口时，相应字段缺省。

## 在场景通道内补绘

`Frame.overlay(pass, projectedFrame)` 在天空绘制完成后、结束前向通道前同步执行。传入相机已应用本帧的投影抖动。[烟花示例](effects.md#烟花与拖尾)在此处使用场景深度测试，让火花参与 HDR 辉光和镜面反射。没有启用时不会创建额外附件。

回调自行绑定管线和资源，并匹配附件的格式、采样数与深度类型。它不能结束通道或提交编码器。需要运动向量的场景还要匹配第二个颜色目标。回调抛出异常时渲染器关闭通道并向调用方传播异常，由宿主放弃该帧。

## 间接光扩展

传入 `new Renderer(device, format, { indirect: probe })` 或同名的 `SceneView` 参数，可使用[环境光探针](environment.md)。它与可选的 PBR 贴图、光照贴图和瓦片光源共用材质绑定组。所有相机都用完后由创建者单独释放探针。

## 让通道读取表面信息

用 `surfaceData: true` 初始化 `Renderer` 或 [SceneView](view.md)，可在主通道之后通过 `renderer.screenInputs()` 取三张同分辨率的贴图。这个选项保留单采样深度，要求主目标为 `rgba16float`，可与运动向量、TAA 和 TSR 组合。直接调用渲染器时省略 `msaa` 或传 `false`。视图会自动选择单采样。

| 图资源和字段      | 格式与语义                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| `depth`           | 相机的实际深度。用 `camera.viewProjection` 的逆矩阵重建世界坐标                                   |
| `normalRoughness` | RGBA8 UNORM，RG 用八面体编码保存世界空间着色法线，B 是感知粗糙度，A 在有表面时为 1，天空为 0      |
| `indirect`        | RGBA16F，RGB 是可遮蔽的间接光，已乘以预曝光、材质遮蔽与前向距离雾透射率。A 是法向入射反射率的亮度 |

主相机颜色、深度和这两张附加贴图在同一次绘制中生成。额外开销为每像素 12 字节，在 2560×1440 时约 42.19 MiB。未启用时两项均省略。镜头中有后绘制的透明效果时应在它们之前合成遮蔽，以免减去被效果覆盖的底色。自定义绘制应声明匹配所有附件的目标格式，可用 `writeMask: 0` 保留底层表面数据。

```wgsl
fn surfaceNormal(rg: vec2f) -> vec3f {
  let p = rg * 2. - 1.;
  let z = 1. - dot(abs(p), vec2f(1));
  let xy = p - select(vec2f(-1.), vec2f(1.), p >= vec2f(0)) * max(0., -z);
  return normalize(vec3f(xy, z));
}
```

例如，遮蔽可见度为 `visibility` 时，在雾和时域重建前将主颜色减去 `indirect.rgb * (1.0 - visibility)`。此操作只影响环境间接光，保留太阳直射、局部灯光和发光。分辨率改变、下一次渲染或视图释放后需重新取得输入。

`renderer.createMaterial({ sampler })` 可为表面贴图单独设置重复寻址或各向异性过滤。上传和生成缩小层级见 [PBR 纹理](textures.md)。

### 自定义材质的纹理足迹

每次绘制可传入 `surfaceParams: [rain, flash, dust, wind]` 一类的四元组。四个数的含义由应用定义，自定义着色器通过 `frame.surfaceParams` 读取 `vec4f`。省略时每个通道都归零，非法长度、非有限数和转换到单精度后溢出的值会被拒绝。参数放在每帧上传的常量里，额外占用 16 字节 RAM 和 16 字节 VRAM。改变它们不会使静态实例失效，也无需重建材质。不同视图可以传不同的值。

`surfaceWGSL` 可直接读取 `uvWidth`，类型为 `vec2f`。它是渲染器在贴图裁切与表面分支之前计算的 `fwidth(f.uv)`。例如条纹沿 U 轴每十个单位重复一次时，可用 `uvWidth.x / 10.` 估算像素在周期中的覆盖宽度，平滑远处边缘。程序化表面应避免在非一致分支内直接取屏幕导数。

### 单独合成透明前景

如果自己编排图，可在启用 `sampleDepth`、`surfaceData` 或 `motion` 的渲染器上调用 `renderer.renderLayers(encoder, target, { ...frame, msaa: false })`。它与 `render` 共享剔除、间接绘制和实例缓冲。返回值是可选的一次性绘制函数。先执行需要不透明深度的全屏效果，然后在同一编码器、同一目标上调用 `drawForeground?.()`，最后解析时域和调色。此时绘制标注 `transparent: "foreground"` 的实例及 `overlay`，后者始终在末尾。重复调用、编码新帧后再调用或销毁后调用都会报错。

普通 `render` 会将这些批次视作常规透明材质，并保留一次绘制和 MSAA 的使用方式。使用 `SceneView` 可[让视图自动编排](view.md#雾前的透明标记)。

### 分材质布局编写表面程序

`surfaceWGSL` 除了代码字符串，也接受 `SurfaceProgram`。它只在创建对应着色模块时接收布局名。返回的 `functions` 是可选的模块级 WGSL，`body` 在 `surface: "custom"` 的表面分支内执行。布局 `plain` 没有 PBR 贴图绑定，`maps` 有贴图绑定，`attributes` 还包含切线与独立顶点透明度。同一个视图中的程序可按布局决定是否生成依赖贴图的代码。

```ts
import { worldNoiseWGSL, type SurfaceProgram } from "@crystal/renderer";

const paint: SurfaceProgram = (variant) => ({
  functions: worldNoiseWGSL,
  body: `
    let erosion = worldNoise(f.world.xz * .84);
    s.albedo *= .8 + .4 * erosion;
    ${variant === "plain" ? "" : "s.roughness = max(s.roughness, .4);"}
  `,
});
```

`worldNoise` 用带符号的整数网格定位四角，再将网格值平滑插值。适合世界坐标与高频材质组合。它仍受单精度坐标本身的分辨率限制。多尺度纹理可用 `worldDx`、`worldDy` 读取表面分支之前计算的世界坐标导数，将其与同样的投影和比例一起传给 `textureSampleGrad`。

### 让一组材质独立编译

将 `surfaceWGSL` 传给 `renderer.createMaterial`，可以为指定材质替换视图级的自定义表面程序。材质仍可使用布局中的纹理、光照、阴影与运动向量。首次绘制按程序函数与顶点布局编译，相同函数和相同布局共享管线。若共享程序需要区分多种饰面，用 `materialVariant()` 读取材质的 `variant`。请保留程序函数的引用，避免在每帧的循环中重新创建。

```ts
const copper = renderer.createMaterial({ surfaceWGSL: paint, variant: 11 });
const zinc = renderer.createMaterial({ surfaceWGSL: paint, variant: 12 });
const hull = { surface: "custom", pbr: copper, mesh, instances } satisfies Batch;
```

[日冕荒原的地形](../examples/heliograph/terrain/ground.ts)单独编译了读取虚拟纹理并写反馈的程序。站房和研究机使用视图的普通程序，无需为地表写请求。更换程序只影响前向表面。阴影与遮挡仍使用同一网格，透明裁切须经 `alphaCutoff` 或 `maskMap` 传入。着色程序来自项目本身，调试协议不接受任意 WGSL 代码。

### 主光透射率

当需要在物体阴影之外衰减主方向光，可提供 `RendererOptions.sunFilter`。[云影](sky.md#云影)是一个可选实现。渲染器调用 `check()` 后读取 `layout` 和 `entries`，把 `wgsl` 中的 `fn sunTransmission(world: vec3f) -> f32` 应用到直射光和清漆反射。返回值钳制到 [0,1]。组 2 的绑定 24 至 26 用于透射率纹理、参数及采样器。若同时提供 `screen`，体积雾可用组 0 的对应绑定求同一函数。自定义过滤器及 WGSL 由项目代码持有，调试客户端不能上传代码。
