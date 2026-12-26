# 从全景照亮材质

`@crystal/environment` 把一张等距柱状全景变成漫反射和镜面环境光。一块粗糙石灰岩会接收宽广天空的颜色，一辆抛光车则会反射云层与地平线。反射探针不包含未拍进全景的物体。直接日光和局部灯仍走独立的 [PBR 前向路径](renderer.md)。

## 最短接法

`panorama` 是设备上已经准备好的二维纹理，例如生成天空的 HDR 纹理。主相机和后视镜可以共享同一个探针。设置下文的 `indirect` 时替换默认的半球环境光，保留静态光照贴图。

```ts
import { EnvironmentProbe } from "@crystal/environment";
import { environmentOperations } from "@crystal/environment/agent";
import { SceneView } from "@crystal/view";

const { device, format } = engine.surface;
const memory = engine.resources;
const probe = new EnvironmentProbe(device, { memory, size: 128, samples: 128 });
const view = new SceneView(device, format, { memory, indirect: probe });
probe.configure({ intensity: 0.85, yaw: Math.PI * 0.25 });

engine.use({
  name: "shore",
  operations: environmentOperations(probe, "shore"),
  draw({ encoder, view: output, width, height, time }) {
    probe.update(encoder, panorama, revision);
    view.render(encoder, output, { width, height, time, camera, batches });
  },
  dispose() {
    view.destroy();
    probe.destroy();
  },
});
```

`camera`、`batches` 和全景内容版本 `revision` 由应用提供。首次渲染前必须在同一设备上调用 `update`，可和绘制共用命令编码器。相同纹理和版本直接返回 `false`。换纹理、变更版本或调用 `invalidate()` 后，下次更新重新过滤并返回 `true`。局部风吹动云层时，可以每隔若干帧更新一次反射。切换天气或大幅改变太阳方向时立即更新。通过引擎或 `submitCommands` 提交的帧发生异常时，探针丢弃未提交的结果。自行丢弃裸编码器时需显式让探针失效。共享者全部退出后，调用者释放探针和输入全景。

全景 `u = 0.5 + atan2(z, x) / (2π)`，`v = 0.5 − asin(y) / π`。推荐使用无太阳圆盘的线性 `rgba16float` 全景，将直接太阳能量只计入日光。带 sRGB 标记的 8 位纹理会在采样时自动转为线性。负色值按零处理，忽略透明度。输入仅限单层、单采样、带 `TEXTURE_BINDING` 的可过滤彩色纹理。

## 预算与算法

`probeSize({ size, samples })` 提前返回分配明细。每面尺寸为 16 至 512 的二次幂。每个卷积像素使用 16 至 1024 个样本。默认 128 像素和 128 个样本占用 1,228,848 字节，包括两张 RGBA16F 立方体、BRDF 表与常量，另计输入与驱动开销。所有视图在创建时对应固定分辨率。一次更新在同一帧计算全部方向。预算不足时可先降尺寸再创建。未安装模块时渲染器没有相关分配和卷积代码。

1. 计算着色器把全景转为[六个标准方向](https://www.w3.org/TR/webgpu/#dom-gputextureviewdimension-cube)并生成辐亮度金字塔。每层只读前一层，不同时读写同一子资源。
2. 余弦加权采样生成 32×32 或更小的漫反射图，存储辐照度除以 π。镜面部分使用 [GGX 预过滤和拆分求和](https://de45xmedrsdbp.cloudfront.net/Resources/files/2013SiggraphPresentationsNotes-26915738.pdf)。从粗到细覆盖原金字塔，采样视图只包含尚未覆盖的层。粗糙度在各层间线性变化，光滑端保留全分辨率。
3. 128×128 的 BRDF 积分表只在首次更新计算。它使用和直接光相符的高度相关 Smith 可见性。根据[多重散射的能量补偿](https://jcgt.org/published/0008/01/03/)估计损失到微表面的能量。尖锐高光、极强的单个亮点及掠射角仍受有限分辨率和预过滤近似影响。

`configure` 替换全部参数。省略时强度为 1、绕 Y 轴的弧度为 0、探针位于无限远。可按[局部立方体视差校正](https://seblagarde.wordpress.com/2012/09/29/image-based-lighting-approaches-and-parallax-corrected-cubemap/)指定一个轴对齐房间。着色点在盒内时，先求反射线和墙面的交点，再从拍摄位置查反射。盒外沿用方向采样。这个模型没有相邻房间混合、遮挡查询或动态几何追踪。

```ts
probe.configure({
  box: { center: [0, 2, 0], halfExtents: [6, 2, 4], position: [1, 1.6, 0] },
});
```

## 诊断与扩展

可按需注册四个操作。以 `shore` 为例，`shore.stats` 检查版本与预算，`shore.sample` 读取一个 `specular`、`diffuse` 或 `brdf` 的线性像素，`shore.configure` 更改强度、旋转及局部盒，`shore.invalidate` 将重算安排在下次更新。试用 `{ map: "specular", face: 4, x: 64, y: 64, mip: 0 }` 读取正 Z 方向。像素读回需要调试权限，后两项需要写权限。

也可以实现 `IndirectLight`。在绑定组 2 使用 16–19 号槽位，`layout` 在管线创建前确定，`bindings()` 在绘制前提供绑定数组。资源改变时换数组以刷新缓存。`wgsl` 注册 `fn bounce(f: Fragment, s: Surface, v: vec3f, f0: vec3f, nv: f32, baked: vec3f) -> vec3f`，返回遮蔽后的线性间接亮度。烘焙值是辐照度。自定义 WGSL 只来自应用代码。

[浏览器验收](../packages/environment/test/browser.ts)用带方向的全景检查六面朝向、材质粗糙度和墙面视差。白炉测试在均匀白色环境中对照不同粗糙度的白色金属和电介质输出，检查能量损失。还覆盖高亮输入、空探针、权限、预算拒绝、取消重算与释放。运行 `pnpm test:gpu` 复验。
