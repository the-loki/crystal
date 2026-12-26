# 以相机为中心的大范围地形

`@crystal/streaming/clipmap` 用固定数量的索引网格覆盖近地与远山。适用于高度场和程序地貌。有洞穴、倒悬岩壁或独立建筑的地方另用[虚拟几何](virtual-geometry.md)或普通网格。按需加载独立区域的内容用[世界分区](partition.md)。

## 让玩法和渲染共用高程

```ts
import { createClipmap, heightmap } from "@crystal/streaming/clipmap";
import { clipmapOperations } from "@crystal/streaming/agent";

const { device } = engine.surface;
const memory = engine.resources;
const land = heightmap({
  values, // 4097 × 4097 个 Float32 高程样本，按行排列
  width: 4097,
  height: 4097,
  origin: [-16384, -16384],
  spacing: 8,
});
const ground = land.heightAt(x, z);
const source = land.upload(device, memory);
const map = createClipmap(device, view.renderer, {
  field: source,
  memory,
  spacing: 1,
  segments: 128,
  levels: 10,
  batch: { surface: "stone" },
});
const operations = clipmapOperations(map, "terrain");

// 在同一提交里先写顶点，后执行相机和光源绘制。
function draw(encoder, target, frame) {
  const tiles = map.update(encoder, frame.camera.position);
  view.render(encoder, target, { ...frame, batches: [...tiles, ...frame.batches] });
}

function dispose() {
  map.destroy();
  source.destroy();
}
```

网格第一列、第一行的世界坐标是 `origin`，向右为 +X，向下为 +Z。采样超出地图时沿用边界高度。CPU 使用双线性插值，GPU 使用同样的四点插值并通过相邻点估算法线。远景三角形之间的插值会丢失小于网格间距的细节。物理碰撞或落地检测应读取玩法的高度场，保持与视觉分档独立。

原始浮点数组由应用持有，调用后视为只读。上传一次生成同尺寸的 R32Float 纹理，无需浮点过滤特性。此例的 CPU 源数据和 GPU 高程各约 64 MiB。CPU 数组的费用由创建者登记，`upload` 登记纹理，`createClipmap` 登记参数和暂存，网格由使用同一账本的渲染器登记。建议用 `ResourceScope` 按依赖顺序持有对象，清理时先销毁地图，再销毁数据源和渲染器。

## 不同尺度如何衔接

中心使用完整网格，之后的每一级以两倍间距向外延伸，中央留下上一层覆盖的方孔。按照相机距样本的距离，将外带逐渐收拢到世界格点中坐标为偶数的点。负坐标也向下取整。边界上的两个细间隔与一个粗间隔共用顶点位置和采样间距。没有垂直裙边，也没有在同一片区域叠放两张深度相近的网格。

设计参考 [GPU Gems 2 的几何裁剪图](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry)。这里用计算通道随相机水平位移重新生成顶点，索引常驻。计算写入和顶点读取分在两个通道，遵守 [WebGPU 的使用范围](https://www.w3.org/TR/webgpu/#usage-scopes)。相机停留或仅改变海拔时直接复用。每个独立观察中心持有单独实例，每次队列提交只更新一次。通过 `submitCommands` 取消录制时自动标记为待重建，应用自行丢弃原生编码器时应调用 `map.invalidate()`。

`segments` 为 16 至 256 之间的 4 的倍数，`levels` 为 1 至 16。最外层边长为 `segments × spacing × 2 ** (levels - 1)`。用本地坐标，任一水平轴距原点应小于最细间距的 2²² 倍。地形网格可以接收阴影或作为遮挡物。若开启投影，动态重建会使阴影缓存失效，应按需要选择投影范围或固定的远景代理。

## 自定义数据与诊断

`field` 也可由项目提供。指定米制 `bounds: [minHeight, maxHeight]` 和实现以下接口的 WGSL。需要纹理或缓冲时传入 `binding: { layout, group }`，在计算阶段从组 1 读取。

```wgsl
fn terrain(p: vec2f, pitch: f32) -> TerrainPoint {
  let h = 20.0 * sin(p.x * 0.002);
  let n = normalize(vec3f(-0.04 * cos(p.x * 0.002), 1.0, 0.0));
  return TerrainPoint(h, n, p / 50., vec3f(0.8, 0.6, 0.4));
}
```

同一位置和间距必须给出相同的高度与法线。输出高度会被限制到声明范围，组 1 资源由宿主持有。源数据更新时调用 `map.invalidate()`。注册上面的操作后，读权限可查询 `terrain.stats`，调试权限可按 `level` 检查 `terrain.ring`，写权限用 `terrain.refresh` 标记刷新。远程客户端不能上传 WGSL。

## 实机检查

`pnpm test:gpu` 逐点核对相邻层级的边界，读回顶点与 CPU 高程比较，在正负坐标和远端用俯视相机检查未覆盖像素。还检查取消、驻留不足、权限、队列完成前保留的显存以及销毁。默认 128 格、10 层、1 米间距，最外层边长 65,536 米，索引提交 253,952 个三角形，含收拢边界的退化三角形。在 NVIDIA Blackwell 上沿对角线从 (−16000, 16000) 到 (16000, −16000) 移动 65 次，网格及参数缓冲保持 11,037,440 字节。该数值不含高程、纹理和渲染目标。

## 保留地平线外的地形

`heightmap` 的 `border` 默认为 0。可为四条边各预留相同数量的单元。自中心规则区域向外，第一个单元与中心间距相同，第二个是两倍，依次增加。第 `k` 个采样点距规则区域边界 `spacing * k * (k + 1) / 2`。CPU 和 GPU 都先按物理位置求所在单元，再在单元内线性插值。法线依然按米估算，UV 覆盖整张图的物理跨度。最外侧仍延续边界高度。

以 4097 × 4097 的内区和 8 米间距为例，加上每边 128 个单元的外围，整张图是 4353 × 4353。单侧额外覆盖 66048 米，内区起点 `[-16384, -16384]` 对应的整图 `origin` 为 `[-82432, -82432]`。实际绘制半径由环数、分段和相机远平面决定，外围面积不应计入可玩区域。
