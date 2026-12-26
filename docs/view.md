# 组合一个 3D 视图

`@crystal/view` 把前向渲染器、线性 HDR 与后处理装入同一张[渲染图](graph.md)。最小用法是 `new SceneView(device, format, { memory })`。不接雾和时域模块时，视图的浏览器构建不含这两套实现。需要完全自定义通道顺序时也可直接组合[渲染器](renderer.md)与单独的着色通道。

## 一个有雾和时域超分的相机

```ts
import { SceneView } from "@crystal/view";
import { viewOperations } from "@crystal/view/agent";
import { Fog } from "@crystal/fog";
import { TemporalUpscaler } from "@crystal/taa";
import { box, camera, transform } from "@crystal/geometry";

const { device, format } = engine.surface;
const memory = engine.resources;
const view = new SceneView(device, format, {
  memory,
  temporal: new TemporalUpscaler(device, { memory }),
  fog: new Fog(device, { memory }),
  exposure: { min: 0.7, max: 1.5 },
});
const mesh = view.renderer.createMesh(box([2, 2, 2]));
view.graph.select({ fog: "volume", exposure: "auto", resolution: "quality" });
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

| 图选项       | 选择及效果                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ao`         | 注入 [AmbientOcclusion](ao.md) 时可选 `half`、`full`、`off`。默认半分辨率，启用单采样表面附件。                                                                      |
| `fog`        | 注入 `Fog` 时可选 `distance`、`height`、`volume`、`off`。默认保留前向距离雾，其他选项会关闭距离雾。见[高度雾和参与介质](fog.md)。                                    |
| `exposure`   | `manual` 为默认。切为 `auto` 在时域解析后测光，切回时释放直方图。见[后处理](post.md)。                                                                               |
| `bloom`      | `scene` 使用当前帧的辉光强度。`off` 跳过亮部提取和降采样，释放中间纹理。                                                                                             |
| `resolution` | 注入 [TSR](tsr.md) 时可选 `quality`、`balanced`、`performance` 和 `native`，分别按 2/3、0.58、1/2 和 1 渲染。默认第一项。原生 [TAA](taa.md) 和 MSAA 路径保持全尺寸。 |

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

## 通过智能体调整

上例可搜索 `island.graph` 获取配置、预览和切换操作。先取图的当前 `revision` 再提交 `selection`，如 `{ fog: "volume", exposure: "auto" }`。绘制后用 `island.fog.sample` 检查格点或 `island.exposure.histogram` 检查直方图。具体参数和权限随启用的扩展从目录读取。没有注册智能体适配器时，视图本身不暴露远程操作。配置只影响呈现，不更改玩法世界和输入回放。
