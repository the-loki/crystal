# 动态物体的体积光照贴图

车辆进入隧道、角色走到彩墙边时，同一个网格的不同部位可接收到不同颜色的反弹光。`@crystal/lights/baked/volume` 复用[平面光照贴图](lightmap.md)的面片、遮挡检测和一次漫反射积分。运行时在片元位置按材质法线查询世界空间辐照度。省略 `irradiance` 时，渲染器不创建体积纹理、绑定或相关的着色指令。

## 接入渲染器

```ts
import { bakeIrradiance, IrradianceVolume, irradianceSize } from "@crystal/lights/baked/volume";
import { Renderer } from "@crystal/renderer";

const options = { grid: [8, 4, 8] as const, capacity: 4, memory };
const budget = irradianceSize(options);
const volume = new IrradianceVolume(device, options);
const renderer = new Renderer(device, format, { memory, irradiance: volume });
const cell = bakeIrradiance({
  grid: options.grid,
  min: [-5, -1, -5],
  max: [5, 5, 5],
  patches: [
    {
      origin: [-4, 0, -3],
      u: [0, 4, 0],
      v: [0, 0, 6],
      normal: [1, 0, 0],
      albedo: [0.85, 0.28, 0.08],
      irradiance: [4, 4, 4],
    },
  ],
  samples: 4,
});
volume.load("garage", cell, 0.75);
```

- `SceneView` 也接受 `irradiance`，可叠加 `indirect: environmentProbe`。局部辐照度加入现有的漫反射计算，保留表面颜色、金属度、遮蔽、清漆、镜面环境光和屏幕空间间接光附件。避免把已有天空或直射项再次烘入面片。
- 开启后，二维 `Batch.lightmap` 的 Alpha 表示已烘焙覆盖率。像素的总烘焙辐照度等于贴图 RGB 加上 `(1 - Alpha) × 体积辐照度`。`bakeLightmap` 生成的 Alpha 为 1，能避免静态表面的重复照明。缺省黑贴图的 Alpha 为 0。纯金属表面跳过体积采样。
- `volume.configure({ intensity: 1, normalBias: 0.02 })` 完整替换设置，省略时强度为 1、偏移为 0。沿材质法线偏移查询点可以让墙面采到朝向一侧的探针。偏移过大会穿过相邻薄壁。
- 在提交使用当前数据的命令后，再替换或卸载区域。多个视图可以共享同一个体积。最后一个使用者结束后依次释放渲染器和 `volume.destroy()`。

## 插值、漏光与分区

每个区域是一只轴对齐包围盒，包含最小端点，排除最大端点。探针位于每个格子的中心，边缘钳制到最近一排探针。用 `blockers` 提供烘焙时的双面遮挡平面。普通三线性过滤仍可能跨越格子内的一堵墙。让墙两侧分别占用一个分区，边界与墙面对齐，使用默认的零渐变距离，即可在这个边界切断插值。

开阔的明暗过渡区应当重叠。给 `load(id, brick, fade)` 传入世界单位的渐变距离，按到最近边界的距离做平滑插值。两块等宽渐变带完全重叠时权重和为 1。所有权重的和超过 1 时归一化，低于 1 时剩余贡献自然衰减，保留原有环境光。相邻两个灯光分区不要在通行区域同时衰减为零。

每个探针保存六个方向的线性 RGB 辐照度。根据单位法线各分量的符号选择三张面，用分量的平方加权，保证权重非负且总和为 1。GPU 用三个 `textureSampleLevel` 调用完成每个命中区域的空间和方向插值。六个面沿三维贴图的 X 轴排布，各分区沿 Z 轴排布，使用 `rgba16float` 存储，每枚探针 48 字节。方向分布是低频近似，斜射细节受六轴采样限制。这里没有动态光源反弹、自动识别墙体或实时多次反弹。

设计参考 [Epic 的逐像素体积光照](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-lightmaps-in-unreal-engine)、[Valve 对六向环境光的说明](https://cdn.akamai.steamstatic.com/apps/valve/2006/SIGGRAPH06_Course_ShadingInValvesSourceEngine.pdf#page=5)和 [Unity 对探针漏光的分析](https://docs.unity.com/en-us/engine/6000.7/manual/lighting-overview/lighting/probevolumes/fixissues/troubleshoot-light-leaks)。

## 预算与控制

`irradianceSize(options)` 给出 `ram`、`vram` 和 `brickBytes`。每个体积固定 1 至 32 个槽，共用探针数量 `grid`，可按分区范围调整采样密度。单区最多 2²¹ 枚探针，图集尺寸还受设备的 `maxTextureDimension3D` 限制。选用小网格，优先把密度分配给光照变化快的房间和通道。

- 在加载阶段或工作线程烘焙。返回值可用结构化克隆传输，`pixels` 是可转移的半精度数组。宿主负责烘焙、暂存和归档的 RAM，上传后体积不保留像素副本。传入 `memory` 后，控制表和固定显存池计入账本。
- 将 `load` 和 `unload` 接到[世界分区](partition.md)的激活及释放回调。同名加载覆盖原槽，满载时新 ID 会被拒绝。卸载只归还槽位，销毁体积才释放图集。`inspect()` 返回已加载区域、设置和字节数。`residentBytes` 是有效内容，`vram` 是池预算。
- `sampleIrradiance(brick, point, normal)` 在 CPU 侧检查一块数据。`await volume.sample(point, normal)` 在 GPU 侧执行渲染时相同的查询，包含渐变、法线偏移和强度，返回材质计算前的线性 RGB。调试时临时占用 48 字节 RAM 和 48 字节 VRAM。避免在绘制循环中等待读回。

```ts
import { irradianceOperations } from "@crystal/lights/baked/agent";

const remove = catalog.install(
  irradianceOperations(volume, "garage", new Map([["garage", () => cell]])),
);
```

[Agent 目录](agent.md)按权限提供 `garage.stats`（读）、`garage.sample`（调试）和 `garage.configure`（写）。宿主提供允许调用的分区工厂时，增加 `garage.sources`（每页最多 20 项）、`garage.load` 和 `garage.unload`。后两项只接受已登记的标识符。工厂由宿主控制，可以返回已有数据或同步烘焙，引用的缓存也由宿主管理。卸载操作集时调用 `remove()`。

## 实测

[回归测试](../packages/lighting/lights/test/baked/irradiance.ts)覆盖单元格边缘、多分区过渡、卸载回退、[环境反射](../packages/lighting/environment/test/irradiance.ts)、控制权限及预算。两枚探针分别在墙两侧 0.5 米处，亮侧红通道为 2。在暗侧距墙 0.05 米处，单一区域跨墙插值得到 0.9，沿墙拆区后 GPU 读数为 0。

用边长 2、中心在原点的立方体测量插值误差。单位反射面片中心在 `[0, 2, 0]`，朝下，反照率为 1，入射辐照度为 π，每面一个采样点。接收法线朝上，三个坐标分别从 -0.75 至 0.75 取 13 个等距样本，共 2,197 个点。与同一单点积分的解析值相比，GPU 辐照度的均方根误差如下。

| 网格         | 单区像素字节 | 均方根误差 |
| ------------ | -----------: | ---------: |
| 4 × 2 × 4    |        1,536 |    0.03872 |
| 8 × 4 × 8    |       12,288 |    0.00611 |
| 16 × 8 × 16  |       98,304 |    0.00168 |
| 32 × 16 × 32 |      786,432 |    0.00049 |

另用 Saltline 的主车、路面和连廊搭建独立对照场景，保留环境反射、局部光、太阳阴影、Hi-Z 和 4× MSAA。静态机位在赛道 1,210 米处。RTX 5090 D v2 在 Chromium 以 2560×1440 渲染，预热 32 帧后采集 192 帧 GPU 时间戳，取三轮中位数。关闭模块时为 1.167 ms，空图集为 1.171 ms，三个重叠的 12 × 6 × 16 分区为 1.229 ms。四槽图集与控制表占用 221,328 字节显存。这些数据只反映该场景的渲染开销。

贴近地面或顶棚的探针可选 `integration: "projected"`。它对每个探针的六个方向执行[投影立体角积分](lightmap.md#按投影立体角积分)。两种算法写出的砖块格式相同，采样和卸载方法一致。
