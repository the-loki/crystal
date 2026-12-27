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

[浏览器验收](../packages/lighting/environment/test/browser.ts)用带方向的全景检查六面朝向、材质粗糙度和墙面视差。白炉测试在均匀白色环境中对照不同粗糙度的白色金属和电介质输出，检查能量损失。还覆盖高亮输入、空探针、权限、预算拒绝、取消重算与释放。运行 `pnpm test:gpu` 复验。

## 让屏幕外的物体映在车身上

`@crystal/environment/local` 的 `LocalReflections` 用一张有透明度的局部立方图覆盖天空镜面光。空像素继续采用天空。漫反射保留原环境与烘焙探针。[屏幕反射](reflections.md)仍可利用当前画面补充更精细的材质细节。

| 只有天空探针和屏幕反射                         | 额外捕获附近建筑和护栏                        |
| ---------------------------------------------- | --------------------------------------------- |
| ![原生反射](images/saltline-local-before.webp) | ![局部反射](images/saltline-local-after.webp) |

[风切海岸](../examples/saltline/)的第 70 步，2560×1440。观察尾翼、蜂窝格栅、轮眉和双排气管。启动时添加 `?reflections=sky` 可以省去局部图。

```ts
import { LocalReflections } from "@crystal/environment/local";
import { localReflectionOperations } from "@crystal/environment/agent";

const local = new LocalReflections(device, probe, { memory, size: 128, capacity: 4096 });
local.configure({ range: 54, radius: 10, projection: 14, strength: 0.67 });
const view = new SceneView(device, format, { memory, indirect: local });
const operations = localReflectionOperations(local, "stage.local");
```

在上面的创建顺序里，`probe` 是现有的天空探针。`operations` 和其他调试操作一起注册。在每次绘制之前更新天空，再按需录制局部反射。下面的 `position` 是车辆上方的世界坐标，`lighting` 含 `ambient`、`sunDirection` 和 `sunColor`，`scenery` 是剔除了车辆自身的环境批次。

```ts
probe.update(encoder, panorama, skyRevision);
if (local.needsCapture(position, 0.2)) {
  local.capture(encoder, { position, lighting, batches: scenery, staticRevision: 0 });
}
view.render(encoder, output, frame);
```

- `range` 是采集距离，`radius` 是影响半径。`projection` 以固定距离近似反射物的深度，适合相机附近的小型物体。强度 `strength` 在 0 至 1 之间。光照改变或相机瞬移可直接调用 `invalidate()`。每次捕获和对应绘制要在下一次捕获前提交。
- 静态批次表可以提供非负整数 `staticRevision`。在同一个数组和版本下，捕获点各坐标轴移动不超过 `min(6, range / 8)` 时复用实例缓冲。光照、视点和六个方向仍重新渲染。变换、颜色、次序、包围盒或网格改变时递增版本。动态集合省略该值，每次捕获重建实例列表。需要原地更新动态画面时用零移动阈值。
- 提供附近的普通索引网格。采集读取线性顶点色、实例色、自发光、太阳和环境光。天空留空，跳过透明物体。贴图、精细阴影、骨骼与间接几何可以另给轻量代理。引擎按传入顺序保留容量内的候选，优先把关键场景传进来。筛选包含移动余量。超过上限的实例记入 `omitted`，不影响主视图。
- 采集用六个反向 Z 方向复用一张深度图。各方向写入独立的[纹理视图](https://www.w3.org/TR/webgpu/#texture-views)，滤波从不同的子资源读取前一层。[显式层级采样](https://www.w3.org/TR/WGSL/#texturesamplelevel)按粗糙度降低清晰度。局部图只做低通滤波，高粗糙度逐渐退回原有 GGX 天空反射。一个捕获点无法表达大型物体上所有视角间的遮挡变化。
- `stage.local.stats` 查看候选、超限数、上传次数和重新捕获次数。`stage.local.sample` 读取预乘光色和覆盖率，面号依次为 +X、−X、+Y、−Y、+Z、−Z。`configure` 整体替换设置，`invalidate` 要求重拍。先销毁使用它的视图，再分别销毁 `local` 和 `probe`。它们借用场景几何。

### 采集成本

`localReflectionSize` 在创建前计算预算。以上配置保留 327,744 字节 RAM 和 1,441,840 字节显存，含实例表、控制数据、128² 六面 RGBA16F 的全部层级和一张 depth32float 深度面。另计主视图已有的几何、驱动对齐与 JS 容器。未选择该子入口时无需额外纹理和采集着色器。

在 [41070aa 的赛道](https://github.com/the-loki/crystal/tree/41070aa/examples/saltline)上加局部反射，使用与 `scripts/profile.mjs --profile native saltline` 相同的回放输入和 Chromium、NVIDIA Blackwell 原生 2560×1440 画布。临时将采样起点设为下表各步，交替使用 `?reflections=sky` 和默认设置。每次预热 60 帧，采样 120 帧。表中为三次运行各自中位数的中位数，单位为毫秒。GPU 时间是整个场景和界面，CPU 是编码时间，二者有重叠。

| 起始步 | 关闭 GPU | 开启 GPU | 关闭 CPU | 开启 CPU |
| -----: | -------: | -------: | -------: | -------: |
|    380 |    4.626 |    4.800 |    2.440 |    2.655 |
|   1040 |    3.923 |    3.935 |    2.255 |    2.340 |
|   1799 |    4.353 |    4.497 |    2.570 |    2.685 |
|   2070 |    4.324 |    4.478 |    2.540 |    2.710 |

桥上第 1040 步这一段，逐帧重传时的 CPU 编码中位数为 2.905 毫秒，对照组为 2.190 毫秒。缓存复用后差距缩小。短时间样本容易受同时运行的其他负载影响，实际项目应重测。
