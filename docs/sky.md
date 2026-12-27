# 大气散射与体积云

`@crystal/sky` 在 GPU 上生成线性 HDR 天空，可供[渲染器](renderer.md)的多个视图和环境探针共用。球形大气默认采用单次散射，可选多次散射和近地沙尘。可选的云层沿世界空间射线积分三维密度和自阴影。省略 `RendererOptions.sky` 时沿用原来的解析天空。

## 加入高空发光层

[极光](../packages/world/sky/src/aurora/index.ts)从独立入口引入。没有 `layer` 的场景不加载其着色器或纹理。可直接用已有 `SkyLayer` 实现，或给出只含 `view` 的静态贴图。宿主拥有图层和它的生命周期。

```ts
import { Atmosphere, night } from "@crystal/sky";
import { Aurora } from "@crystal/sky/aurora";

const aurora = new Aurora(device, { width: 2048, memory, heading: 0, steps: 68 });
const sky = new Atmosphere(device, { layer: aurora, width: 2048, memory });
sky.update(encoder, { ...night, time, position: eye, upper: 1 });
```

- `upper` 是线性亮度系数。设为 0 或省略时跳过图层更新，仍保留贴图。若启动时未绑定图层，正值会被拒绝。完成渲染后先调用 `sky.destroy()` 再调用 `aurora.destroy()`。同一批提交中的多个视图只能共用一个观察点和一份天空。
- 图层贴图只覆盖上半球，线性 RGB，水平方向环绕，垂直方向从天顶到地平线。横坐标 0.5 对应 +X，0.25 对应 −Z。动态源的 `update(encoder, state)` 必须在内容变化后返回新的整数版本。版本变化会重建全景，保持散射表的独立缓存。云层用透射率衰减发光层。按深度合成云时去掉背景发光，防止前景几何染上天空花纹。环境探针可通过 `sky.texture()` 取到带发光层的完整全景。
- `Aurora` 在水平面生成随时间折叠的粒子通量，沿视线对 84 至 337 千米的同心壳层采样。弧带的形态、亮度与颜色均作过艺术调整。高度与通量分解参考 [Lawlor 与 Genetti 的实时体积极光研究](https://dspace.zcu.cz/items/0bd963cb-b034-4899-8f0c-515ccd7c92e0)，颜色参考 [NASA 对高层大气发光的说明](https://science.nasa.gov/sun/auroras/)。这里没有磁场模拟或空间天气预报。
- `aurora.configure` 可调从正北顺时针起算的方位弧度、近弧中心距离 `offset`（12 至 380 千米）、动画速度 `speed`（0 至 16）和积分步数 `steps`（12 至 96）。位置单位和时间来自天空。只改变视点时重用通量贴图，单独改变亮度时重用整层。刷新通量时[同帧生成四级缩小图](textures.md#帧内更新)，依据各段在平面上的覆盖范围过滤采样。
- `auroraSize(2048)` 包含 2048 × 512 的 HDR 图、四级 1536 × 960 通量图以及参数缓冲，共 16,222,240 字节显存和 64 字节参数数组。精确值按资源载荷统计，驱动对齐与编译开销另计。用 `sky.stats` 确认 `hasLayer`。`auroraOperations` 从 `@crystal/sky/agent` 引入，注册读状态和写设置两项，可传入刷新缓存的回调。修改后在下一次提交生效。

## 在主视图更新一次

```ts
import { Atmosphere, sunset } from "@crystal/sky";
import { Renderer } from "@crystal/renderer";
import { Fog } from "@crystal/fog";
import { PostProcessor } from "@crystal/post";

const sky = new Atmosphere(device, { width: 2048, memory });
const post = new PostProcessor(device, format, { hdr: true, memory });
const renderer = new Renderer(device, post.sceneFormat, { sky, sampleDepth: true, memory });
const fog = new Fog(device, { memory });

function draw(encoder, target, frame) {
  sky.update(encoder, {
    ...sunset,
    clouds: { ...sunset.clouds, wind: [8, 2] },
    position: frame.camera.position,
    time: frame.time ?? 0,
  });
  const environment = { ...sky.environment(), ...frame.environment };
  renderer.render(encoder, post.source(frame.width, frame.height), { ...frame, environment });
  fog.render(encoder, post.sourceTexture(), renderer.screenInputs(), {
    sky: false,
    layers: [{ density: 0.009, falloff: 0.14 }],
  });
  post.render(encoder, target, { bloom: 0.068, threshold: 1.25 });
}
```

`sky.environment()` 返回冻结的主光方向、经大气衰减的直射光、近似环境光和天空色。日月中直射贡献较大的光源驱动方向光和阴影。默认关闭材质内的距离雾。[体积雾](fog.md)设 `sky: false` 可避免重复覆盖天空。启用 [TAA](taa.md) 或 [时域超分](tsr.md) 时，先画低分辨率场景和雾，再做时域重建、[后处理](post.md)和 UI。天空使用渲染器的相机旋转速度，云的平流没有独立运动向量，突变天气时可重置时域历史。

镜面与主视图可共享同一设备和同一 `sky`，分别创建自己的渲染器。使用主相机位置更新一次，再画所有视图。相机转动不改变全景。距离很远或天气不同的观察点应各用一个实例。一次提交中重复相同更新安全，同一编码器里改变已使用的参数会抛错。先提交本帧，再录制下一帧，避免并发覆盖共享的 uniform。最后一个视图停止使用后，宿主调用 `sky.destroy()`，并分别销毁各渲染器、雾和后处理器。

## 参数与预设

直接传入 `daylight`、`sunset`、`night` 可切换多云白天、金色日落和月夜。每次 `update` 都接收完整配置，省略 `clouds` 时晴空无云。覆盖嵌套字段时如示例展开原有 `clouds`。建议用同一位置、时间和视角切换 `clouds: false` 作对照。

- `position` 是 Y 向上的世界坐标。默认每单位一米，`metersPerUnit` 指定比例。海拔按非负高度计算，支持到 80 千米。默认 `horizon: "local"` 保持水平地平线，大气查找表以 10 米为单位更新。`"planet"` 会计算球形地平线和落到地面的视线路径，按 1 米高度更新，适合飞行视点。两者的云层都使用连续高度。`ground` 为线性反照率，远景仍需地形。
- `sunDirection` 和 `moonDirection` 从观察点指向光源，会自动归一化。`sunIntensity`、`moonIntensity` 为相对强度，默认 9.4 和 0，`sunTint` 是线性 RGB。`sunRadius` 和 `moonRadius` 表示视半径，单位弧度。日落和月夜预设放大了天体。程序化月面根据日月方向改变亮面，`stars` 控制固定在世界方向的星点，默认 0。
- `rayleigh`、`mie` 和 `ozone` 分别缩放分子散射、气溶胶和臭氧剖面，基准值为 1。`anisotropy` 控制气溶胶的前向散射，默认 0.79，范围 −0.95 至 0.95。
- `clouds: true` 使用默认参数。对象中的 `base` 和 `thickness` 分别为云底高度和厚度，默认 1200 与 1050 米。`coverage` 控制密度场阈值，范围 0 至 1，并不等于画面中云的面积比。`density` 为每千米的消光系数上限。`scale` 放大纹理尺度。密度为 0，或覆盖与卷云量都为 0 时释放三维纹理。
- `time` 为模拟秒数，`wind` 是 X、Z 方向的米每秒速度，默认 `[13, 4]`。暂停时保持时间不变，回放时从游戏时钟取值。宿主可按固定时间间隔更新天空，或固定观察点用于远景。更新过慢会使云运动呈现跳步。
- `steps` 是沿视线的积分段数，整数 4 至 96。大区间会以两到三个样本过滤细节，每个受光位置另取五个朝向光源的样本估算自阴影。
- `clouds.distance` 控制云层绘制距离，单位米，范围 1000 到 250000，默认 23000。高空视点需覆盖到云壳的斜距。`offset: [x, z]` 将整片云场平移指定米数，每轴不超过 100 万米。风在此基础上继续平流。
- `clouds.convection` 在 0 到 1 之间调整积云的起伏、边缘侵蚀、前向散射和背光银边。默认 0 保留原云形。启用后，视点接近或进入云层时，采样位置逐渐改为沿相机距离对数分布，缓解掠射方向的水平条纹。
- `clouds.storm` 在 0 和 1 之间调整积雨云的云底、向下风方向延伸的云砧和多次散射，默认 0。可与 `convection` 一同使用，参见[从积云到雷暴](#从积云到雷暴)。
- `clouds.cirrus` 在 0 到 1 之间控制薄卷云，默认 0。以云顶上方 2 千米和海拔 9.8 千米中较高者为卷云高度。可用 `{ coverage: 0, cirrus: 0.25 }` 只保留卷云。

## 日出、沙尘与多次散射

![日冕荒原的清晨，太阳从地平线下升起，山脊和湖面逐渐被照亮](images/sky-dawn.webp)

图中四帧取自 2560 × 1440 的飞行测试。让视线大致朝向 −Z，保持相机海拔约 800 米，按行观察太阳高度约 −3.5、−0.5、2.5 和 5.4 度的变化。太阳下方的山脊由[体积雾](fog.md)衔接，颜色和天空共用同一份环境光估计。

```ts
sky.update(encoder, {
  ...daylight,
  position: camera.position,
  time,
  horizon: "planet",
  sunDirection: [0.12, height, -1],
  sunRadius: 0.038,
  sunIntensity: 9.3,
  sunTint: [1, 0.925, 0.825],
  ground: [0.27, 0.17, 0.09],
  multipleScattering: 1,
  dustOpticalDepth: 0.036,
  dustHeight: 1800,
  ozone: 1.3,
  mie: 0.72,
  clouds: {
    base: 2230,
    thickness: 2480,
    coverage: 0.21,
    density: 9.4,
    scale: 1.12,
    distance: 97000,
    convection: 0.9,
    cirrus: 0.14,
    offset: [2200, 2200],
    steps: 56,
  },
});
const environment = sky.environment();
const haze = { ...fogOptions, sky: false, color: environment.fogColor };
```

- `multipleScattering` 范围为 0 到 1，默认 0。设为 1 时，在直接入射和单次散射上叠加高阶散射，并让环境补光、黎明天色和日月升落的过渡使用同一套大气剖面。日月视半径会影响地平线附近的可见面积，放大天体也会延长初升和落下的时间。食甚时 `fogColor` 已包含遮挡衰减。固定的日间雾色会使低光照下的远景泛白。
- `dustOpticalDepth` 范围为 0 到 2，默认 0。它表示从海平面垂直向上积分得到的额外沙尘消光光学厚度，以 550 纳米附近的绿色通道为基准。可从 0.025 至 0.05 试调晴朗沙漠，0.15 至 0.35 试调扬沙。下方的沙尘层在逆光时产生更暖的光晕。场景中的局部尘雾、颗粒和地形遮蔽仍需独立绘制。
- `dustHeight` 为沙尘密度降至海平面值约 37% 的高度，单位米，范围 250 至 8000，默认 1800。沿视线在靠近稠密层处加密积分。相同光学厚度下，较小的高度会让飞行器更快离开近地尘层。沙尘可单独使用。气溶胶的[光学厚度和单次散射反照率](https://earth.gsfc.nasa.gov/climate/data/deep-blue/science)描述不同性质，这里的 RGB 光谱与高度分布采用固定近似。

启用高阶散射时，GPU 用 32 个固定球面方向积分太阳照度、沿途透射和地面反射。用几何级数估计后续各次散射，按光源高度角和海拔记录单位入射光的响应。思路来自 [Hillaire 的多次散射近似](https://diglib.eg.org/items/8a3e5350-18b3-46bd-9274-3add5af88c75)。日出时地球阴影的高度、臭氧对黄绿光的吸收和高空补光共同影响地平线的冷暖层次，参考[暮光与臭氧研究](https://acp.copernicus.org/articles/23/14829/2023/acp-23-14829-2023.html)和[反暮光弧观测](https://opg.optica.org/ao/abstract.cfm?uri=ao-54-4-b194)。CPU 用四个高度区间近似环境补光，避免每帧读回。该模型适合实时渲染，采用三通道近似，省略偏振、折射及空间变化的尘层。

`Sky multiple scattering` 使用 48 × 24 的 `rgba16float` 表，额外占 9216 字节显存。飞行、风和光源运动复用这张表。改变空气成分、沙尘剖面或地面反照率会重建。把 `multipleScattering` 调回 0 会释放纹理。Agent 沿用 `sky.set` 写入上述参数，`sky.stats` 返回生效值、`diffuseBytes` 和 `diffuseUpdates`。

实测 Chromium、NVIDIA Blackwell、2048 × 1024 全景，预热 18 次，随后改变观察高度和太阳角度并计时 90 次。晴空下单次散射 GPU 更新中位数为 0.031 毫秒。启用上面的多次散射和沙尘后为 0.042 毫秒，沙尘逐帧变化时为 0.055 毫秒。加上 56 步积云，在云下时为 0.476 毫秒，在云中时为 1.015 毫秒。计时范围从天空计算首个通道至全景完成，不含天空背景绘制、环境探针、云影和[深度合成](aerial-clouds.md)。飞行和日食过场可逐帧更新，固定视点可降低更新频率。

### 逆光和高云墙

![盐湖上空的云墙和雷达站背后的浓云，左右为改进前后原像素](images/sky-cloud-banks.webp)

图中左侧是初版多次散射，右侧用同样的 56 步预算按观察距离重新分配采样。上排能看到横纹消退，下排浓云遮住了太阳。高质量采样随 `multipleScattering` 渐入，设为 1 时采样区间固定在相机周围的同心球壳上。每个宽区间按前后透射率选取受光位置，自阴影的过滤范围随云层厚度和采样间距变化。光源附近的射线会延后结束积分，防止微小的残余透射率被太阳盘放大。全景、深度合成和地面云影共用同一片密度场。默认与增强全景的计算管线按需编译，共用三维噪声纹理。

#### 给云层添加局部光源

例如闪电照亮云底时，将 `clouds.flash` 传给 `sky.update` 或 `sky.set`。只支持一个球形光源。位置按世界坐标，半径用米，颜色是线性 RGB 辐亮度。

```ts
const flash = {
  position: [12248, 2450, -2920] as const,
  radius: 1150,
  color: [1.6, 2.2, 3.8] as const,
};
sky.update(encoder, {
  ...daylight,
  position: [12804, 1938, -1564],
  clouds: { ...daylight.clouds, base: 2090, thickness: 4200, flash },
});
```

`radius` 在 1 到 250000 之间，各颜色通道在 0 到 256 之间。光源随云密度积分，只改变命中其范围的体素辐亮度。天空全景和[穿云](aerial-clouds.md)共用这次计算。它不参与晴空散射、云影透明度或物体表面照明，场景可以用同一位置与时间驱动 [Forward+](lights.md) 点光和雷声。下一次更新省略 `flash`，或将颜色设成全零即可关闭。该功能增加 32 字节 uniform 和两份各 32 字节的 RAM 暂存，不分配新纹理。生效时 `sky.stats` 的 `flash` 返回相对相机的米制位置、半径和颜色。

## 从积云到雷暴

![清晨盐湖、风暴脊雷达站、云砧背光和飞出积雨云的四个视角](images/sky-storm.webp)

这四帧来自 HELIOGRAPH 的 2560 × 1440 飞行。模拟时钟每次前进 1/60 秒，天空全景为 3072 × 1536，云影和[穿云](aerial-clouds.md)同时开启。下例沿用前面的日间光照参数，给海拔约 1900 米的山顶雷达站留出 190 米云下空间。`strength` 是游戏按天气或飞行位置传入的 0 到 1 之间的值。

```ts
import type { CloudOptions } from "@crystal/sky";

const clouds = {
  base: 2090,
  thickness: 4200,
  storm: 0.92 * strength,
  coverage: 0.26 + 0.235 * strength,
  density: 10.8,
  scale: 1.12,
  convection: 1,
  cirrus: 0.14,
  steps: 56,
  distance: 97000,
  offset: [2200, 2200],
  wind: [13, 4],
} satisfies CloudOptions;
```

`clouds.storm` 在 0 到 1 之间控制积雨云的形状与照明，默认 0。可以独立开启，和 `multipleScattering` 共用增强采样。它沿用现有的三维噪声、全景和参数缓冲，单独调整时不重算大气或噪声。云量或密度为 0 时不生成积雨云。Agent 可用 `sky.set` 调节，`sky.stats` 的 `storm` 显示生效值。

- `coverage` 决定天气系统的覆盖阈值，`storm` 塑造低矮的云底、上升气柱和向下风方向铺开的云砧。上升气流强的区域有高出云砧的塔顶。形态参考 [NASA 的积雨云观测](https://science.nasa.gov/earth/earth-observatory/the-anatomy-of-a-thunderstorm-78101/)和[美国国家气象局的风暴观测指南](https://www.weather.gov/media/oun/spottertraining/basicspotterguide.pdf#page=21)。连续调整强度时宜保持 `scale` 和 `convection` 稳定，避免整片云场伸缩。闪电和降雨由场景控制。
- 云砧沿 `wind` 的方向展开。风速恒定时，云底的水平位移等于 `offset + time × wind`。要模拟变风，可用游戏固定步长积分位移，并把 `累计位移 − time × 当前风速` 计入 `offset`。这样风向变化时云底不会跳动。无风时云砧按 +X 方向展开。
- 受光使用云内光学厚度模拟方向光和多次散射的不同衰减。背光亮边采用平滑的高光压缩，浓云底部仍保留天空散射光。对近云只估计相机与命中点之间的空气散射，避免云后的地平线映到云前。长采样区间按透射率分别计算远处各段的受光，在爬升时减少远处亮点闪动。

实测同一台设备，以 2560 × 1440 原生分辨率飞过低空、云底、云中和两处云顶，五条航线均启用 `storm: 1`，每条预热 18 帧后记录 90 帧。下表列出五条航线各自 GPU 中位数的最小值和最大值。计入天空散射、56 步全景、768 × 768 的 32 步云影和全分辨率 56 步深度合成，未计入地形、探针和后处理。表中显存仅为全景纹理。

| 全景尺寸    | 全景显存 | GPU 中位耗时范围 |
| ----------- | -------: | ---------------: |
| 2048 × 1024 |   16 MiB |     1.08–1.70 ms |
| 3072 × 1536 |   36 MiB |     1.59–3.11 ms |
| 4096 × 2048 |   64 MiB |     2.32–4.28 ms |

常规飞行可用 2048 × 1024。逆光近景和窄视角拍摄可提高全景分辨率，缓解细小云缘放大后的台阶。

## 飞行与日蚀

下面的配置适合观察点朝向 −Z、垂直视场约 1.04 弧度的沙漠飞行场景。为在 2560 × 1440 下看清日冕，示例放大了日月视半径，太阳直径约 96 像素。让角色和地形使用同一份 `sky.environment()`，固定覆盖 `sunColor` 会使地表直射光无法跟随遮挡变化。

```ts
import { daylight, type SkyOptions } from "@crystal/sky";

function eclipseWeather(seconds: number): SkyOptions {
  const t = Math.min(1, Math.max(0, seconds / 90));
  const u = 2 * t - 1;
  return {
    ...daylight,
    horizon: "planet",
    sunDirection: [0.12, 0.24, -1],
    sunRadius: 0.038,
    moonRadius: 0.04,
    sunIntensity: 8.2,
    ground: [0.62, 0.29, 0.125],
    mie: 0.84,
    ozone: 1.3,
    eclipse: { progress: 0.5 + 0.5 * u * (0.25 + 0.75 * u * u), inclination: 0.16 },
    clouds: {
      base: 2230,
      thickness: 2480,
      steps: 56,
      distance: 97000,
      coverage: 0.21,
      density: 9.4,
      scale: 1.12,
      convection: 0.9,
      cirrus: 0.14,
      offset: [1615, 2020],
    },
    time: seconds,
  };
}

sky.update(encoder, { ...eclipseWeather(time), position: camera.position });
```

- `eclipse.progress` 为 0 时初亏，0.5 时两圆盘同心，1 时复圆。示例在食甚附近放慢月球移动。`inclination` 以弧度控制轨迹在太阳切平面中的倾角，默认 0。自动轨迹接管 `moonDirection`。若需偏心轨迹，传入 `eclipse: true` 和自定的 `moonDirection`。两种模式下月球都只参与遮挡。省略 `eclipse` 或传 `false` 恢复独立的日月光源。
- `sky.inspect().obscuration` 是日面被遮挡的面积比例。按角半径求两圆重叠面积，可表现部分遮挡、全食和环食。该比例影响直射光、环境光、天空和云层。日冕与日面边缘亮度在显示片元里求值，云层仍会遮住它们。云场在世界空间中固定，此例用默认风速平流 45 秒后，偏移恰为 `[2200, 2200]`。换观测点时应在食甚时复查云隙。
- 全景天空渲染在场景几何之后。飞行穿云或遮挡高山时，挂接可选的[深度合成通道](aerial-clouds.md)。还可以独立开启[云影](#云影)。卷云是薄层近似。日冕和全食时地平线的余辉用于视觉表现，未模拟月球地形、天体历表或移动的地面本影。
- 海岸赛车可从 `{ ...daylight, horizon: "planet", mie: 0.29, ozone: 1.36, clouds: { ...daylight.clouds, convection: 0.85, cirrus: 0.11, distance: 64000, steps: 48, coverage: 0.35, scale: 1.22, base: 2200, thickness: 1700 } }` 开始试调。

球面地平线附近加密采样参考 [Hillaire 的大气渲染研究](https://sebh.github.io/publications/egsr2020.pdf)。分层云形、按高度变化的密度和散射近似参考 [Schneider 的云层创作讲义](https://d3d3g8mu99pzk9.cloudfront.net/AndrewSchneider/Nubis-Authoring-Realtime-Volumetric-Cloudscapes-with-the-Decima-Engine-Final.pdf)。食甚时的日冕、色球层与地平线余辉依据 [NASA 对日食阶段的说明](https://science.nasa.gov/eclipses/future-eclipses/eclipse-2024/what-to-expect/)设计。

## 探针、诊断与预算

`sky.texture()` 在首次更新后返回可直接用作 `TEXTURE_BINDING` 的等距柱状 `rgba16float` 二维纹理。方向 `d` 归一化后，`u = 0.5 + atan2(d.z, d.x) / (2π)`，`v = 0.5 - asin(d.y) / π`。使用 U 环绕和 V 钳制。RGB 是未预曝光的线性辐亮度，A 是云透射率。太阳盘、月面及星点在背景片元中独立绘制，环境探针只采到大气、云和地面，可避免重复烘焙太阳盘直射。调用方负责按需预过滤。全景原地更新，纹理对象保持不变，可按 `inspect().updates` 判断是否重烘。

提交后才可调用 `await sky.readPixel(x,y)` 或 `await sky.readPixels()`。后者返回 `{ width, height, data }`，`data` 为紧排线性 RGBA 的 `Float32Array`，由调用方持有。读回会额外申请行宽对齐的暂存缓冲与 CPU 内存。常规绘制无需读回。

`skyOperations(sky, "sky", apply)` 从 `@crystal/sky/agent` 导出。`sky.stats` 要求读取权限，报告环境、地平线模式、日面遮挡比例、云层距离与形状、尺寸、有效性、更新次数和资源字节数。`sky.sample` 要求调试权限，接受整数像素坐标。提供回调时才注册有写入权限的 `sky.set`。回调接收已校验的一组天气覆盖值，由宿主写入 ECS 并在下一帧应用，传空对象恢复关卡配置。观察点和时间仍由游戏控制。

全景占 `width × height × 8` 字节，默认 1024 × 512。大气查找表固定为 256 × 96 × 8 字节。另有 256 字节 GPU 参数、两份各 256 字节 CPU 参数。仅在有云时申请 `noiseSize³ × 4` 字节的三维纹理，默认边长 96。共享 [Memory](resources.md) 在分配前记账，在已提交工作结束后归还。使用 `submitCommands` 时，录制失败会自动使天空失效。手动放弃命令时调用 `sky.invalidate()` 并重新更新。计数器统计录制次数，包含放弃的录制。

下表是在一台 NVIDIA Blackwell 设备的 Chromium 中用时间戳查询得到的参考值。使用 `daylight`，三维噪声边长 96，逐帧改变风的相位，预热 16 次，再测 60 次。只计 `Sky panorama` 通道，排除了初次编译、噪声构建、背景绘制和后处理。不同设备、云量和视点会改变成本。

| 全景尺寸    | 步数 |   显存字节 |   中位数 |      P95 |
| ----------- | ---: | ---------: | -------: | -------: |
| 512 × 256   |   16 |  4,784,384 | 0.067 ms | 0.068 ms |
| 1024 × 512  |   40 |  7,930,112 | 0.306 ms | 0.320 ms |
| 2048 × 1024 |   40 | 20,513,024 | 0.633 ms | 0.647 ms |
| 2048 × 1024 |   64 | 20,513,024 | 0.913 ms | 0.943 ms |
| 4096 × 2048 |   64 | 70,844,672 | 2.324 ms | 2.359 ms |

`Sky scattering` 在大气、日月光源、遮挡比例、地平线模式或量化高度变化时重算。球面模式改变地表反照率也会重算。`Cloud noise` 在首次启用或失效后计算一次。平移和风只更新带云的全景。日蚀和多次散射都关闭时，仅改天体半径或星光强度只需上传参数。静止画面不录制上述通道。可用 `pnpm test:gpu` 核对光谱趋势、世界坐标平流、位置变化、多视图、取消重试、权限和资源回收。

大气球壳、光学厚度和消光常数参考 [Bruneton 的公式](https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/functions.glsl.html)和 [Hillaire 的地球参数](https://github.com/sebh/UnrealEngineSkyAtmosphere/blob/183ead5bdacc701b3b626347a680a2f3cd3d4fbd/Application/SkyAtmosphereCommon.cpp#L11-L44)。[透射率](https://www.pbr-book.org/4ed/Volume_Scattering/Transmittance)与[相函数](https://www.pbr-book.org/4ed/Volume_Scattering/Phase_Functions)决定沿途衰减和入射方向的权重。实时预算取舍参考 Epic 的[天空大气](https://dev.epicgames.com/documentation/en-us/unreal-engine/sky-atmosphere-component-in-unreal-engine)与[体积云](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-cloud-component-in-unreal-engine)。这里使用自研 WGSL 做单次散射积分和可选的高阶散射估计。

## 从同一片天空照亮物体

将 [EnvironmentProbe](environment.md) 传给视图的 `indirect`，并将 `Atmosphere` 传给同一视图的 `sky`。每帧先运行 `sky.update(encoder, weather)`，再执行 `probe.update(encoder, sky.texture(), sky.inspect().updates)`，最后按 `sky.environment()` 绘制。静止天空会复用各级环境反射。风吹云层时全景可能每帧更新，若不需要逐帧更新反射，可将探针的版本号改用游戏维护的低频版本。

### 日食相位实拍

![沙丘上空的日照随遮挡改变，右下为高空机位](images/sky-eclipse.webp)

![初始偏食、食既前后、食甚与生光的日冕近景](images/sky-corona.webp)

取自固定相机和大气参数的 2560×1440 天空测试场景，图中各格为缩图或局部原像素。沙丘是测试地形。使用放大的天体视半径以便观察，轨迹由程序驱动。

## 云影

`@crystal/sky/shadows` 提供可选的主光透射率图，可与常规阴影或虚拟阴影同时使用。直接渲染时按以下顺序准备。

```ts
import { CloudShadows } from "@crystal/sky/shadows";
import { Renderer } from "@crystal/renderer";

const sunFilter = new CloudShadows(device, sky, { memory, span: 32768, size: 512 });
const renderer = new Renderer(device, format, { sky, sunFilter, memory });
function draw(encoder, target, frame, weather) {
  sky.update(encoder, { ...weather, position: frame.camera.position, time: frame.time });
  sunFilter.update(encoder);
  renderer.render(encoder, target, { ...frame, environment: sky.environment() });
}
```

同一帧的网格、不透明与透明 PBR、清漆高光和[体积雾](fog.md)都能使用同一张透射率图。过滤只作用于主方向光。发光面、局部灯、环境探针和静态烘焙光不跟着变黑。雾的 `shadows: false` 可独立关闭雾中的采样。

投影平面取云底，横向中心按纹素对齐。GPU 从云顶向下积分天空使用的三维密度。RGBA 各自存从云底、四分之一、二分之一和四分之三高度向上的透射率。按接收点高度插值，云顶及以上完全透光。云层没有启用、主光接近地平线或强度为零时跳过计算。投影边缘淡出，外侧不受影响。近似局限包括平面云底、四层插值和有限水平覆盖。薄卷云不单独投影。

- `span` 是以米计的水平宽度，默认 32768，`size` 是边长像素数，默认 512。默认 24 步，范围 4 至 96，须为 4 的倍数。`strength` 取 0 至 1，默认 0.84。
- 默认占 GPU 1048624 字节，CPU 48 字节。着色器复用天空的三维噪声。日冕荒原选用 61440 米、768 像素和 32 步，占 GPU 2359344 字节。投影启用时为网格增加一个可过滤的纹理、采样器和统一缓冲。见 [WebGPU 纹理格式能力](https://www.w3.org/TR/webgpu/#texture-format-caps)。
- `sunFilter.configure({ strength: 0 })` 暂停投影，保留纹理。省略整个入口可免去分配和运行开销。停止使用时先释放渲染器，再销毁 `sunFilter` 和 `sky`。
- 通过 `@crystal/sky/agent` 的 `cloudShadowOperations(sunFilter, "stage.clouds.shadow")` 注册 `stats` 和 `set`。检查启用状态、分辨率、采样数、更新次数、显存或设置强度，下一帧生效。

| 日冕荒原的同一机位，强度 0                             | 强度 0.82                                                       |
| ------------------------------------------------------ | --------------------------------------------------------------- |
| ![盐湖与山体的日照](images/heliograph-lake-clear.webp) | ![云影覆盖湖面和岸边的山坡](images/heliograph-lake-clouds.webp) |
