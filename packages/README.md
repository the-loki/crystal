# Crystal 包目录

先按功能找包，再从包的 `exports` 中选入口。下面的目录只影响源码位置。比如 [render/view](render/view/) 的包名是 `@crystal/view`，开启运动模糊时从 `@crystal/view/motion` 导入。

| 目录                  | 从这里找                                                                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [runtime](runtime/)   | [core](runtime/core/) 固定步 ECS 与事件、[engine](runtime/engine/) 应用与插件、[agent](runtime/agent/) 操作目录与传输、[jobs](runtime/jobs/) 并行任务、[math](runtime/math/) 向量矩阵与相机、[resources](runtime/resources/) 驻留预算与资产 |
| [gameplay](gameplay/) | [abilities](gameplay/abilities/) 技能与效果、[animation](gameplay/animation/) 动画、[audio](gameplay/audio/) 声音、[input](gameplay/input/) 输入映射、[physics](gameplay/physics/) Jolt 与物理 Worker                                       |
| [content](content/)   | [geometry](content/geometry/) 过程网格、[gltf](content/gltf/) GLB 解析与蒙皮、[textures](content/textures/) 纹理、[pages](content/pages/) 共享页表与虚拟纹理、[streaming](content/streaming/) 几何流送与虚拟几何                            |
| [render](render/)     | [gpu](render/gpu/) WebGPU 设备、[graph](render/graph/) 渲染图、[renderer](render/renderer/) 3D 绘制与 GPU 剔除、[view](render/view/) 视图合成、[2d](render/2d/) 精灵与自绘界面、[effects](render/effects/) 粒子                             |
| [lighting](lighting/) | [lights](lighting/lights/) 局部光与烘焙、[environment](lighting/environment/) 环境探针、[shadows](lighting/shadows/) 虚拟阴影贴图                                                                                                           |
| [world](world/)       | [spatial](world/spatial/) 空间层级、[partition](world/partition/) 世界分区、[terrain](world/terrain/) 环形地形网格、[volumes](world/volumes/) 空间体积、[fog](world/fog/) 雾、[sky](world/sky/) 大气与云、[water](world/water/) 水面        |
| [screen](screen/)     | [ao](screen/ao/) 环境光遮蔽、[post](screen/post/) 曝光与后处理、[taa](screen/taa/) WebGPU TAA 与 TSR、[temporal](screen/temporal/) 原生超分宿主接口                                                                                         |

## 选择入口

在应用的 `package.json` 里按包名声明依赖。比如下面两个导入对应 `"@crystal/2d": "workspace:*"` 和 `"@crystal/resources": "workspace:*"`。一个包的多个子入口共用同一条依赖。

```ts
import { UI } from "@crystal/2d/ui";
import { Assets } from "@crystal/resources/assets";
```

- 只需要矩阵、相机或相机轨迹时选 `@crystal/math`，它没有运行时依赖。`@crystal/geometry` 仍导出原有的数学接口。
- 用 `@crystal/terrain` 生成跟随相机的环形网格。分块读取、虚拟几何和基于 `GeometryStream` 的 `createTerrain`、`terrainSource` 仍在 `@crystal/streaming` 及其子入口。
- 需要额外的调试操作时，显式引入相应的 `/agent` 子入口，并在应用中声明 `@crystal/agent`。用 `node scripts/api.mjs` 查看可导入的入口，或执行 `node scripts/api.mjs MotionBlur --from @crystal/view/motion` 定位某个接口。

## 迁移旧导入

以下旧入口已移除。同步修改源码导入、依赖清单和自定义打包脚本。前六行的 `/agent` 后缀原样保留，例如 `@crystal/ui/agent` 改为 `@crystal/2d/ui/agent`。

| 旧入口                               | 新入口                         |
| ------------------------------------ | ------------------------------ |
| `@crystal/ui`                        | `@crystal/2d/ui`               |
| `@crystal/assets`                    | `@crystal/resources/assets`    |
| `@crystal/virtual-texture`           | `@crystal/pages/texture`       |
| `@crystal/lightmap`                  | `@crystal/lights/baked`        |
| `@crystal/motion`                    | `@crystal/view/motion`         |
| `@crystal/reflections`               | `@crystal/view/reflections`    |
| `@crystal/lightmap/volume`           | `@crystal/lights/baked/volume` |
| `@crystal/streaming/clipmap`         | `@crystal/terrain`             |
| `@crystal/streaming/terrain-shadows` | `@crystal/terrain/shadows`     |

`clipmapOperations` 和 `terrainShadowOperations` 改从 `@crystal/terrain/agent` 导入。`geometryOperations` 和 `virtualMeshOperations` 仍从 `@crystal/streaming/agent` 导入。

仓库内的示例和锁文件已同步。更新已有检出后执行 `pnpm install --frozen-lockfile` 刷新工作区链接，普通 ESM 消费者再执行 `pnpm build`。在自己的工作区修改了依赖清单时，用 `pnpm install` 更新自己的锁文件。

## 新代码放在哪里

- 只被一项功能使用的实现，放在该功能的 `src/` 下，测试在对应的 `test/` 下。包之间通过公开入口引用。
- 共享同一套数据、宿主和生命周期，但允许单独选用的功能，优先用子入口。主入口避免重新导出整项可选功能，确保跳过该功能时也能跳过它的代码。
- 有独立使用场景和依赖边界时再拆包。例如数学计算可以脱离网格与 WebGPU，环形地形可以脱离几何归档。跨包测试放在消费方，避免为测试引入反向依赖。
- 新包放在 `packages/<领域>/<包名>/`，入口在 `exports` 中声明 `crystal` 源码、`types` 声明及 `default` ESM。更新上表后用 `pnpm check` 验证依赖和独立消费，用 `pnpm size --json` 检查各个浏览器入口实际保留的代码。详见[验证边界](../docs/testing.md)。
