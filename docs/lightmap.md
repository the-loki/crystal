# 烘焙一次漫反射间接光

`@crystal/lightmap` 在 CPU 上把静态反射面片贡献的辐照度烘焙成可过滤的 `rgba16float` 纹理。适合把彩墙、屋檐或地面反射的颜色叠加到另一个平面上。游戏世界可以保留面片参数，贴图由呈现层在加载时生成并复用。

## 接入网格

```ts
import { bakeLightmap, uploadLightmap } from "@crystal/lightmap";

const baked = bakeLightmap({
  width: 48,
  height: 48,
  receiver: {
    origin: [-2, 0, -2],
    u: [4, 0, 0],
    v: [0, 0, 4],
    normal: [0, 1, 0],
  },
  patches: [
    {
      origin: [-2, 0, -2],
      u: [0, 0, 4],
      v: [0, 2, 0],
      normal: [1, 0, 0],
      albedo: [0.72, 0.1, 0.035],
      irradiance: [4, 3.6, 3.2],
    },
  ],
  samples: 6,
});

const texture = uploadLightmap(device, baked);
const floor = { mesh, instances, lightmap: texture.createView() };
```

上述地板从世界坐标 `(-2, 0, -2)` 延伸到 `(2, 0, 2)`，红墙位于左侧。接收面 `receiver` 的 `origin` 对应网格 UV0 的 `(0, 0)`，完整位移 `u` 与 `v` 分别指向 `(1, 0)` 和 `(0, 1)`。`normal` 指定正面，并与两个位移垂直。一个批次共用一张贴图。不同位置上的实例若所受光照不同，应分批绘制。贴图不再使用后调用 `texture.destroy()`。

## 模型与范围

- 每个反射面片的 `albedo` 是 0 至 1 的线性 RGB 反射率，`irradiance` 是已经到达该面的直接辐照度，可以大于 1。由场景提供面片上的直接照明和阴影估计。接收面的直接光仍由渲染器计算。
- 每个纹素从中心采样。反射面按 `samples × samples` 个等面积子面中心积分，默认 4×4。每个可见子面贡献 `albedo × irradiance × cos接收 × cos反射 × 子面面积 / (π × 距离²)`。背向贡献为零。参见 [PBRT 的漫反射模型](https://www.pbr-book.org/4ed/Reflection_Models/Diffuse_Reflection)与[光传输面积积分](https://www.pbr-book.org/4ed/Light_Transport_I_Surface_Reflection/The_Light_Transport_Equation)。
- 反射面片本身和可选的 `blockers` 都作为双面遮挡物。仅检测两点之间的有限线段，排除端点。`blockers` 使用 `origin`、`u` 和 `v` 定义平行四边形。其他场景物体不会自动参与遮挡。
- 对过近的面片，粗采样可能高估反弹能量。总形状系数超过 1 时会归一化。提高采样数可减少近距离误差与遮挡边缘的条带。最终各通道限制在半精度可表示的范围，最大值 65504。
- `baked.pixels` 是线性 RGBA 的 `Float16Array`，A 固定为 1。此模块需支持该数组类型的运行环境。`baked.sample(u, v)` 对量化后的纹素执行边界钳制和双线性采样，方便在上传前核对数据。
- 渲染器把烘焙值作为漫反射辐照度，再应用接收表面的材质与遮蔽。当前只处理显式平行四边形和一次静态反弹，无自动 UV 展开、镜面传输、多次反弹或动态更新。面片、遮挡或光源变化后需重新烘焙。
