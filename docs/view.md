# 组合一个 3D 视图

从 `@crystal/view/standard` 导入 `createStandardView`，即可用标准配置绘制 3D 场景。它返回 `SceneView`，把前向渲染、线性 HDR、环境遮蔽、雾、时域重建与后处理装入同一张[渲染图](graph.md)。主视图和阴影统一使用[反向 Z](renderer.md#反向-z)。

```ts
import { createStandardView } from "@crystal/view/standard";

const { device, format } = engine.surface;
const view = createStandardView(device, format, { memory: engine.resources });
```

默认按画布原生分辨率做[时域重建](tsr.md)，使用半分辨率[环境遮蔽](ao.md)、[高度雾](fog.md)和 2048 像素的太阳阴影图。GPU 先剔除视锥外的实例。只有同一视图内同时存在有效的 `occluder: true` 遮挡物和候选物体时才构建遮挡深度层级。带裁剪平面的视图会跳过这一步。可以在创建视图时传 `occlusion: false`，也可在单帧关闭遮挡测试。

## 启动前增删或替换模块

只导入需要的工厂即可按需打包。下面的场景保留环境遮蔽和雾，将时域解析换成原生 TAA。只需要雾的项目可以改用 `effects: { fog: createFog }`，并从同一入口单独导入 `createFog`。

```ts
import { createView, standardEffects } from "@crystal/view/standard";
import { TemporalAA } from "@crystal/taa";

const view = createView(device, format, {
  memory: engine.resources,
  effects: {
    ...standardEffects,
    temporal: (gpu, options) => new TemporalAA(gpu, options),
  },
  fog: "height",
  ao: "full",
});
```

`standardEffects` 是只读的预设。独立工厂有 `createAmbientOcclusion`、`createFog` 和 `createTemporalUpscaler`，分别填入 `ao`、`fog` 和 `temporal`。每个工厂接收设备和可选内存账本组成的配置，必须返回这个视图专用的新实例。初始化失败会释放已返回的实例。构造成功后调用一次 `view.destroy()` 即可释放整套视图。

传 `effects: {}` 可裁掉这些效果及其操作。已装入的环境遮蔽和雾可设为 `off`，保留稍后切换的能力。只有支持超分的时域模块才可选择 `resolution`。未安装相应模块却选择了它的档位时，创建过程会报错。重置智能体的雾和环境遮蔽参数时会恢复启动模式。

需要自己管理创建顺序时，可从 `@crystal/view` 直接使用 `new SceneView(device, format, { memory })`。这一入口默认不引入前述三个效果，也可直接注入已建好的实例，并在 `initial` 中指定图的初始选项。要自定义整个通道顺序，也可以直接组合[渲染器](renderer.md)与单独的着色通道。

## 一个有雾和时域超分的相机

```ts
import { createStandardView } from "@crystal/view/standard";
import { viewOperations } from "@crystal/view/agent";
import { box, camera, transform } from "@crystal/geometry";

const { device, format } = engine.surface;
const memory = engine.resources;
const view = createStandardView(device, format, {
  memory,
  resolution: "quality",
  fog: "volume",
  exposure: { min: 0.7, max: 1.5 },
});
const mesh = view.renderer.createMesh(box([2, 2, 2]));
view.graph.select({ exposure: "auto" });
engine.use({
  name: "island",
  systems: [],
  operations: viewOperations(view, "island"),
  draw({ encoder, view: target, width, height, time }) {
    view.render(encoder, target, {
      width,
      height,
      time,
      camera: camera({ position: [4, 3, 6], target: [0, 0, 0], aspect: width / height }),
      batches: [{ mesh, instances: [{ model: transform(), motionId: 1 }] }],
      fog: { layers: [{ density: 0.03, height: 0, falloff: 0.1 }], slices: 32 },
      post: { bloom: 0.15, threshold: 1.1 },
    });
  },
  dispose() {
    view.destroy();
  },
});
```

`width` 与 `height` 始终是最终输出像素数，`view.size(width, height)` 返回三维场景的实际渲染尺寸。相机传入未抖动矩阵。镜头切换时传 `resetHistory: true`，移动物体赋稳定的 `motionId`。时间使用秒且允许暂停。视图接管传入的时域、环境遮蔽和雾实例，每个视图使用独立的实例。每次记录后提交一次，结束时 `view.destroy()` 同时释放这些模块、后处理和渲染器。另行创建的材质贴图和扩展资源仍由创建者管理。

| 图选项       | 选择及效果                                                                                                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ao`         | 注入 [AmbientOcclusion](ao.md) 时可选 `half`、`full`、`off`。默认半分辨率，启用单采样表面附件。                                                                                                           |
| `fog`        | 注入 `Fog` 时可选 `distance`、`height`、`volume`、`off`。标准入口默认高度雾，直接构造时默认前向距离雾。其他选项会关闭距离雾。见[高度雾和参与介质](fog.md)。                                               |
| `exposure`   | `manual` 为默认。切为 `auto` 在时域解析后测光，切回时释放直方图。见[后处理](post.md)。                                                                                                                    |
| `bloom`      | `scene` 使用当前帧的辉光强度。`off` 跳过亮部提取和降采样，释放中间纹理。                                                                                                                                  |
| `resolution` | 注入 [TSR](tsr.md) 时可选 `quality`、`balanced`、`performance` 和 `native`，分别按 2/3、0.58、1/2 和 1 渲染。标准入口默认 `native`，直接注入时默认 `quality`。原生 [TAA](taa.md) 和 MSAA 路径保持全尺寸。 |

`view.graph.preview({ fog: "height" })` 可以先看依赖与读写关系。`select` 在后续绘制中生效，图修订变化会重置时域历史和测光。主通道 `Forward` 写 `hdr`，按需生成 `depth` 和 `motion`。可选环境遮蔽在雾之前读取 `depth`、`normalRoughness` 和 `indirect`，输出 `occluded`。雾合成后的颜色为 `fogged`，时域输出为 `resolved`，最后 `Grade` 写 `screen`。这些名称表示逻辑版本。高度雾在原 HDR 上混合，TSR 同时使用低分辨率 `hdr` 和全尺寸 `display` 两张纹理。想在色调映射前加自定义效果时，可在 `view.graph.use` 里插入通道并改写下游的读依赖。具体绑定和分配由扩展负责。

```ts
const remove = view.graph.use("water", (passes) => [
  { name: "Mirror", writes: ["waterReflection"], run: (ctx) => drawReflection(ctx) },
  ...passes.map((pass) =>
    pass.name === "Forward" ? { ...pass, reads: [...(pass.reads ?? []), "waterReflection"] } : pass,
  ),
]);
```

这里的 `drawReflection` 由应用实现，使用 `ctx.encoder` 和 `ctx.scene`。后者含内部尺寸和实际渲染设置。用 `ctx.output` 可取得显示尺寸和原始场景数据。HUD 放在 `view.render` 之后。卸载扩展时调用 `remove()`。

## 用同一帧检查表面

标准视图内已有表面附件。自定义视图需在启动前启用 `surfaceData: true`。从单独的入口安装检查通道，设备与显示格式应和视图一致。

```ts
import { SurfaceInspector } from "@crystal/view/inspection";
import { inspectionOperations } from "@crystal/view/agent";

const inspection = new SurfaceInspector(device, format, view, { memory });
inspection.configure({ mode: "depth", split: 0.5, range: 20000 });
engine.use({
  name: "island.surfaces",
  systems: [],
  operations: inspectionOperations(inspection, "island.inspect"),
  dispose: () => inspection.destroy(),
});
```

左边保留调色结果，右边直接按内部渲染像素取样。把 `split` 设为 0 可全屏观察，设为 1 会保留原画面。通道在调色之后、游戏 HUD 之前绘制，所以调色和辉光不会改变读数。深度为零的天空显示为深蓝灰。透明层不会得到独立的材质附件。

| `mode`      | 观察内容                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| `depth`     | 根据反向 Z 和逆视图投影矩阵恢复与相机的距离。深蓝、青、橙分别对应零、对数中点和 `range`，单位同场景。  |
| `normal`    | 将世界空间法线的 X、Y、Z 从 −1 至 1 映射到红、绿、蓝。                                                 |
| `roughness` | 粗糙度，黑色光滑，白色粗糙。                                                                           |
| `fresnel`   | 正入射时的反射率 F₀ 亮度。常见电介质约为 0.04。                                                        |
| `indirect`  | 主通道保存的间接光。除去预曝光，使用 `gain` 缩放并压缩到可显示范围。                                   |
| `motion`    | 从当前像素指向上一帧的位移。红色偏右、绿色偏左下、蓝色偏左上。亮度随位移和 `gain` 增大。需要时域附件。 |

通过 `island.inspect.stats` 查询状态，使用 `island.inspect.set` 修改参数。读权限不包含修改。检查仅在开启时安装渲染图通道，增加 112 字节的常驻 CPU 数组和 112 字节的 GPU 参数缓冲，复用已有的表面纹理。首次开启和关闭会改变图的修订，切换检查内容和调整分界线会保留时域历史。设置 `mode: "off"` 可卸下通道并释放缓冲。手动管理时先销毁检查器，再销毁视图。

## 通过智能体调整

上例可搜索 `island.graph` 获取配置、预览和切换操作。先取图的当前 `revision` 再提交 `selection`，如 `{ fog: "volume", exposure: "auto" }`。绘制后用 `island.fog.sample` 检查格点或 `island.exposure.histogram` 检查直方图。具体参数和权限随启用的扩展从目录读取。没有注册智能体适配器时，视图本身不暴露远程操作。配置只影响呈现，不更改玩法世界和输入回放。

## 雾前的透明标记

增压门、准星和导航信标需要被近处实物挡住。常规透明材质不写深度，后续雾、屏幕反射和云层会用它后面的山或墙计算距离。启动时为视图传入 `foreground: true`，将这些批次标成 `transparent: "foreground"`，即可在上述通道完成后按原场景深度做反向 Z 测试，再送入时域重建、泛光和调色。可在 `view.graph.inspect()` 或智能体的 `view.graph.stats` 中核对顺序。普通的 `transparent: true` 批次仍在前向通道混合。

此配置使用单采样深度，复用 HDR、速度和表面附件。没有前景实例和 `frame.overlay` 时不会开启额外 GPU 渲染通道。标记不写速度和深度，跨帧跟踪仍受背后物体运动影响。需要随距离变淡时，应从标记自身的位置计算透明度。远处雨幕、瀑布等仍应使用普通透明通道。
