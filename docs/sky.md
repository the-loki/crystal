# 大气散射与体积云

`@crystal/sky` 在 GPU 上生成线性 HDR 天空，可供[渲染器](renderer.md)的多个视图和环境探针共用。日照、蓝天和地平线来自球形大气的单次散射。可选的云层沿世界空间射线积分三维密度和自阴影。省略 `RendererOptions.sky` 时沿用原来的解析天空。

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

- `position` 是 Y 向上的世界坐标。默认每单位一米，`metersPerUnit` 指定比例。海拔按非负高度计算，支持到 80 千米。大气查找表以 10 米为单位更新，云层使用连续高度。模型针对地面与近云层相机，下半球使用 `ground` 线性反照率近似，远景仍需地形。
- `sunDirection` 和 `moonDirection` 从观察点指向光源，会自动归一化。`sunIntensity`、`moonIntensity` 为相对强度，默认 9.4 和 0，`sunTint` 是线性 RGB。`sunRadius` 和 `moonRadius` 表示视半径，单位弧度。日落和月夜预设放大了天体。程序化月面根据日月方向改变亮面，`stars` 控制固定在世界方向的星点，默认 0。
- `rayleigh`、`mie` 和 `ozone` 分别缩放分子散射、气溶胶和臭氧剖面，基准值为 1。`anisotropy` 控制气溶胶的前向散射，默认 0.79，范围 −0.95 至 0.95。
- `clouds: true` 使用默认参数。对象中的 `base` 和 `thickness` 分别为云底高度和厚度，默认 1200 与 1050 米。`coverage` 控制密度场阈值，范围 0 至 1，并不等于画面中云的面积比。`density` 为每千米的消光系数上限。`scale` 放大纹理尺度。覆盖或密度为 0 时释放三维纹理。
- `time` 为模拟秒数，`wind` 是 X、Z 方向的米每秒速度，默认 `[13, 4]`。暂停时保持时间不变，回放时从游戏时钟取值。宿主可按固定时间间隔更新天空，或固定观察点用于远景。更新过慢会使云运动呈现跳步。
- `steps` 是沿视线的积分段数，整数 4 至 96。远处的大区间使用两点密度采样和按步长过滤的细节，每个有贡献的区间另取五个朝向光源的样本估算自阴影。云层在约 23 千米外淡出。此模型使用单层云壳、有限距离的近似补光，不能向地表投射云影，也不模拟全球天气。

## 探针、诊断与预算

`sky.texture()` 在首次更新后返回可直接用作 `TEXTURE_BINDING` 的等距柱状 `rgba16float` 二维纹理。方向 `d` 归一化后，`u = 0.5 + atan2(d.z, d.x) / (2π)`，`v = 0.5 - asin(d.y) / π`。使用 U 环绕和 V 钳制。RGB 是未预曝光的线性辐亮度，A 是云透射率。太阳盘、月面及星点在背景片元中独立绘制，环境探针只采到大气、云和地面，可避免重复烘焙太阳盘直射。调用方负责按需预过滤。全景原地更新，纹理对象保持不变，可按 `inspect().updates` 判断是否重烘。

提交后才可调用 `await sky.readPixel(x,y)` 或 `await sky.readPixels()`。后者返回 `{ width, height, data }`，`data` 为紧排线性 RGBA 的 `Float32Array`，由调用方持有。读回会额外申请行宽对齐的暂存缓冲与 CPU 内存。常规绘制无需读回。

`skyOperations(sky, "sky", apply)` 从 `@crystal/sky/agent` 导出。`sky.stats` 要求读取权限，报告环境、尺寸、有效性、更新次数和资源字节数。`sky.sample` 要求调试权限，接受整数像素坐标。提供回调时才注册有写入权限的 `sky.set`。回调接收已校验的一组天气覆盖值，由宿主写入 ECS 并在下一帧应用，传空对象恢复关卡配置。观察点和时间仍由游戏控制。

全景占 `width × height × 8` 字节，默认 1024 × 512。大气查找表固定为 256 × 96 × 8 字节。另有 192 字节 GPU 参数、两份各 192 字节 CPU 参数。仅在有云时申请 `noiseSize³ × 4` 字节的三维纹理，默认边长 96。共享 [Memory](resources.md) 在分配前记账，在已提交工作结束后归还。使用 `submitCommands` 时，录制失败会自动使天空失效。手动放弃命令时调用 `sky.invalidate()` 并重新更新。计数器统计录制次数，包含放弃的录制。

下表是在一台 NVIDIA Blackwell 设备的 Chromium 中用时间戳查询得到的参考值。使用 `daylight`，三维噪声边长 96，逐帧改变风的相位，预热 16 次，再测 60 次。只计 `Sky panorama` 通道，排除了初次编译、噪声构建、背景绘制和后处理。不同设备、云量和视点会改变成本。

| 全景尺寸    | 步数 |   显存字节 |   中位数 |      P95 |
| ----------- | ---: | ---------: | -------: | -------: |
| 512 × 256   |   16 |  4,784,320 | 0.055 ms | 0.066 ms |
| 1024 × 512  |   40 |  7,930,048 | 0.245 ms | 0.443 ms |
| 2048 × 1024 |   40 | 20,512,960 | 0.524 ms | 0.766 ms |
| 2048 × 1024 |   64 | 20,512,960 | 0.770 ms | 1.396 ms |
| 4096 × 2048 |   64 | 70,844,608 | 1.937 ms | 2.538 ms |

`Sky scattering` 仅在大气、日月光源或量化高度改变时重算。`Cloud noise` 在首次启用或失效后计算一次。平移和风只更新带云的全景。仅改天体半径或星光强度只需上传参数。静止画面不录制上述通道。可用 `pnpm test:gpu` 核对光谱趋势、世界坐标平流、位置变化、多视图、取消重试、权限和资源回收。

大气球壳、光学厚度和消光常数参考 [Bruneton 的公式](https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/functions.glsl.html)和 [Hillaire 的地球参数](https://github.com/sebh/UnrealEngineSkyAtmosphere/blob/183ead5bdacc701b3b626347a680a2f3cd3d4fbd/Application/SkyAtmosphereCommon.cpp#L11-L44)。[透射率](https://www.pbr-book.org/4ed/Volume_Scattering/Transmittance)与[相函数](https://www.pbr-book.org/4ed/Volume_Scattering/Phase_Functions)决定沿途衰减和入射方向的权重。实时预算取舍参考 Epic 的[天空大气](https://dev.epicgames.com/documentation/en-us/unreal-engine/sky-atmosphere-component-in-unreal-engine)与[体积云](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-cloud-component-in-unreal-engine)。这里使用自研 WGSL 和单次散射积分，未求解完整多次散射。

## 从同一片天空照亮物体

将 [EnvironmentProbe](environment.md) 传给视图的 `indirect`，并将 `Atmosphere` 传给同一视图的 `sky`。每帧先运行 `sky.update(encoder, weather)`，再执行 `probe.update(encoder, sky.texture(), sky.inspect().updates)`，最后按 `sky.environment()` 绘制。静止天空会复用各级环境反射。风吹云层时全景可能每帧更新，若不需要逐帧更新反射，可将探针的版本号改用游戏维护的低频版本。
