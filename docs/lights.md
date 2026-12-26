# Forward+ 屏幕瓦片光照

`@crystal/lights` 给[渲染器](renderer.md)增加点光源和聚光灯。静态场景设置一次灯表，移动灯具时从 ECS 的当前状态重新提取灯表。模拟、关卡与开关状态仍由游戏世界维护。

```ts
import { ForwardPlus, type Light } from "@crystal/lights";
import { Renderer } from "@crystal/renderer";

const lights = new ForwardPlus({ tileSize: 16, maxLights: 2048, maxPerTile: 64 });
const sceneLights: Light[] = [
  { type: "point", position: [1, 2, 0], color: [1, 0.36, 0.1], intensity: 2, radius: 4 },
  {
    type: "spot",
    position: [-2, 4, 0],
    direction: [0, -1, 0],
    innerAngle: 0.25,
    outerAngle: 0.65,
    color: [0.4, 0.6, 1],
    intensity: 12,
    radius: 8,
  },
];
lights.setLights(sceneLights);
const renderer = new Renderer(device, format, { lights, memory: engine.resources });
```

`setLights` 校验并复制本次完整列表。失败时保留上一份有效列表。相机移动无需重复调用。`list()` 返回独立副本，可供调试工具或有权限的智能体查询。调用 `setLights([])` 后从下一次绘制起清空统计并释放瓦片索引。每个独立视角使用单独的 `ForwardPlus` 实例，`renderer.destroy()` 自动释放对应设备资源。

## 灯具和材质

- `position` 使用世界坐标，`color` 使用非负线性 RGB，`intensity` 是非负强度乘数。点光按距离平方的倒数衰减，距离平方最小取 0.0001。到达正数半径 `radius` 前再乘 `max(0, 1 - (距离 / 半径)⁴)²`，半径外为零。
- 聚光灯的 `direction` 表示从灯具射出的方向，必须非零。轴线与锥面的夹角使用弧度，满足 `0 ≤ innerAngle < outerAngle ≤ π/2`。内锥保持全强度，内外锥之间按余弦插值的平方衰减。这些约定参考 [Khronos 点光与聚光规范](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_lights_punctual/README.md#light-types)，本引擎使用相对曝光，未做物理照度标定。
- 局部光与太阳光复用同一组 GGX、Smith、Schlick 和漫反射函数。每片元按实际世界距离、法线和锥角求值。局部光暂不投影，也不产生额外的间接光。`frame.shadows` 只控制定向光的阴影。

## GPU 瓦片和过载

渲染图在颜色通道前执行光源列表计算，思路见 [AMD Forward+ 示例](https://github.com/GPUOpen-LibrariesAndSDKs/ForwardPlus11)。每个工作组负责一个屏幕瓦片，按相机矩阵和实际像素边界构造六个裁面，支持正交、透视和末端不足一格的瓦片。点光用半径球测试，聚光灯用包住有限光锥的球测试。零功率灯直接剔除。当前不做深度预通道或沿视线分层，所以列表是保守候选集，可能包含无可见接收面的灯。

每 64 盏灯并行测试一次。每个工作组用两个 32 位掩码记录命中结果，按 [WGSL 屏障语义](https://www.w3.org/TR/WGSL/#workgroupbarrier-builtin)同步，按低位命中数量计算写入位置。**过载时按输入列表顺序保留每格最先命中的灯**。把影响玩法或辨识度的主灯放在前面，后面的灯在过载处可能不参与照明。单个瓦片的过载不会覆盖相邻瓦片。

| 选项         | 默认值 | 取舍                                                                       |
| ------------ | ------ | -------------------------------------------------------------------------- |
| `tileSize`   | 16     | 物理像素边长，可选 8、16、32。缩小瓦片能减少误选，也会增加工作组和列表数量 |
| `maxLights`  | 4096   | 总灯数硬上限。超过时拒绝更新                                               |
| `maxPerTile` | 64     | 每格保留的候选数，提高后增加显存及最坏情况下的着色成本                     |

提交该帧后按需调用 `await lights.readStats()`。它读取五个 GPU 计数器，常规绘制无需等待。返回结果包括以下字段。

- `lights` 为本次绘制输入灯数，`tileSize`、`columns`、`rows`、`tiles` 和 `maxPerTile` 描述瓦片网格。
- `activeTiles` 为有候选灯的瓦片数，`references` 为实际存储的灯光引用总数。同一盏灯覆盖多个瓦片时会重复计数。
- `maxCandidates` 为截断前的单格最大候选数。`overflowTiles` 是超限格数，`dropped` 是这些格子舍弃的引用总数。

## 内存与验证

传入[共享预算](resources.md)后，固定 GPU 载荷为 `48 × maxLights + 100` 字节，非空帧的瓦片列表占 `4 × tiles × (maxPerTile + 1)` 字节。改变网格尺寸时可能短暂同时占用新旧列表。CPU 端保留 80 字节相机和网格常量。灯表变化时按每盏灯 48 字节申请临时打包空间，上传后归还。读回时临时申请 20 字节 RAM 和同等 VRAM。JS 灯具描述和驱动开销不计入载荷。销毁的 GPU 缓冲在队列完成后归还预算。

网格不能超过设备调度或存储绑定限制，瓦片数乘输入灯数必须在 32 位无符号整数范围内。预算不足会抛出 `BudgetError`。未向渲染器传入 `lights` 时不会创建这些缓冲、计算管线和着色器绑定。

`pnpm test:gpu` 验证真实像素、相机移动、透视近远裁剪、聚光灯半影、边缘瓦片、空列表和 1,025 盏候选灯同时命中。测试还覆盖 4 倍 MSAA、虚拟阴影与材质扩展共用、预算不足后的重试和卸载回收。这些测试验证行为，不代表目标设备的千灯帧率。

## 智能体调光

按需导入 `@crystal/lights/agent` 的 `lightOperations(lights, prefix, apply)`。默认前缀为 `lights`。`lights.list` 只读，默认列出 16 盏，单页上限 64，支持 `offset` 和 `limit`。`lights.grid` 要求调试权限，读取已绘制画面的分块统计。只取第一个批次时也可直接用 `lights.list(0,16)`，仅复制选中的描述符。

只有提供 `apply` 回调时才注册 `lights.set`。持有写权限的智能体用 `{lights:[...]}` 替换后续帧的灯组。最多 64 盏，同时遵守场景的 `maxLights`。空数组关闭局部光，`{}` 传入 `undefined` 取消覆盖。整组校验通过后才调用回调，宿主在下一帧用 `lights.setLights(override ?? sceneLights)` 合并选择。无任何智能体依赖的场景仍可单独导入 `ForwardPlus`。
