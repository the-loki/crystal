# 分页几何与山地远景

`@crystal/streaming` 按视图选择一组能覆盖完整模型的几何页。每个驻留页持有一个 `@crystal/renderer` 网格。CPU 管理层级和异步请求，GPU 继续对送入渲染器的实例执行相机与光源剔除，再间接绘制。游戏世界仍持有地形参数与相机状态，页面驻留属于呈现侧缓存。

## 生成一片山地

```ts
import { createTerrain } from "@crystal/streaming";

const mountains = createTerrain(renderer, {
  center: [0, 0],
  size: 240,
  segments: 16,
  maxDepth: 4,
  skirt: 4,
  rootError: 6,
  maxBytes: 2 * 1024 * 1024,
  maxLoads: 4,
  height: (x, z) => 9 * Math.sin(0.06 * x) * Math.cos(0.04 * z),
  color: (_x, y, _z, normal) =>
    normal[1] < 0.86 ? [0.18, 0.16, 0.14] : [0.055, 0.11 + 0.003 * y, 0.06],
  surface: "stone",
});

const view = { position: camera.position, height: pixelHeight, fovY: 1, errorPixels: 9 };
const terrainBatches = mountains.update(view);
renderer.render(encoder, target, {
  width: pixelWidth,
  height: pixelHeight,
  camera,
  batches: [...otherBatches, ...terrainBatches],
});
```

从 ECS 读取当前相机生成 `view`。在每帧编码前调用一次 `update`，上一帧需已提交。返回的批次可直接与其他场景批次组合。停止使用时调用 `mountains.destroy()`，最后再释放渲染器。加载界面和离线截图可用 `await mountains.settle(view)` 等当前计划完成。若更新了相机，旧任务放弃原视图，保留最新批次。

- 世界坐标采用 Y 向上。`center` 是 XZ 平面的中心，`size` 是正方形边长。`height(x,z)` 返回世界高度，`color(x,y,z,normal)` 返回线性 RGB。两者应可重复求值。法线使用统一步长的中心差分，高度函数应允许在边界外一个采样步长处求值。
- `segments` 是每页每边的网格段数，默认 16。根层深度为 0，每向下一层分成四块，默认到深度 4。所有层共用全地形 UV，正 U 对应正 X，正 V 对应正 Z。
- `skirt` 是沿页边向下延伸的世界距离，默认边长的 1/64，设为 0 关闭。陡坡上需根据相邻层最大高度差调整。裙边遮挡接缝，无法保证从地形下方观察时连续。
- `rootError` 是根层的世界误差估计，默认边长的 1/32，每层减半。内置源用四角和中心高度加误差余量估计纵向范围。存在尖峰时应提高估计或改用预计算包围盒。

## 选页、加载与回收

透视相机的 `fovY` 采用弧度，`height` 使用视口物理像素高度。投影误差近似为 `几何误差 × height / (2 × 最近距离 × tan(fovY / 2))`。最近距离从相机到页包围盒计算。超过 `errorPixels` 的簇按误差从大到小尝试细分，默认阈值 3 像素。视场方向不参与预取，最终绘制时由渲染器再做视锥剔除。可参照 [Cesium 的层级选择说明](https://cesium.com/learn/cesium-native/ref-doc/selection-algorithm-details.html)理解屏幕空间误差与替换式细分。

1. 根页同步上传。细分前先为全部兄弟页预留预算，继续保有父页。只有全部子页安装成功才整体替换，加载途中仍绘制父页。
2. `maxBytes` 默认 8 MiB，覆盖计划内顶点和索引数据，包含祖先和待载入的页面。渲染器的实例缓冲、驱动开销、来源保留的 CPU 数据与传输中的副本另计。`maxLoads` 限制尚未结束的加载任务总数，默认 4。已发送取消信号但仍在运行的请求也占用槽位。
3. 加载成功的数据在下一次更新中安装。离开当前计划的网格释放并取消请求，迟到结果直接丢弃。共享预算中若有等待 GPU 完成的显存释放，上传受阻时会保留已计费的待安装页，暂停新请求，在下次更新时重新尝试。此时 `settle()` 可以先返回父页。其他失败也保留父页，调用 `retry()` 清除失败记录，在下一次更新中重试。
4. `stats()` 提供驻留页数 `resident`、载荷字节 `residentBytes`、计划字节 `reservedBytes`、当前请求数 `pending`、等待取消完成的请求数 `canceling`、待安装数 `ready`、失败原因 `failed`、送绘页 ID `selected`、累计释放数 `released` 和本轮预算阻止的细分数 `budgetLimited`。GPU 可见数应另从 `renderer.readStats()` 取得。

## 自定义几何源

`new GeometryStream(renderer, source, options)` 接受 `GeometrySource`。根元数据 `root` 对应同步提供的 `initial` 网格。`load(cluster, signal)` 异步返回同一世界坐标系中的 `MeshData`，可从文件、网络或工作线程获取。这里的 `signal` 是平台的 `AbortSignal`。加载器应响应取消并及时结束。内置 `terrainSource(options)` 在当前线程异步生成四叉树页面，计算昂贵时可替换其加载器。

每个簇有全局唯一的 `id`、`depth`、世界包围盒 `min/max`、世界误差 `error`、准确的顶点与索引总字节数 `bytes`，以及按需返回下一层的 `children()`。叶子返回空数组。内容生产方需保证每组子页可完整替换父页，边界兼容。当前实现支持层级页面，不包含任意模型的自动分簇、压缩或软件光栅化。

## 共享资源预算

使用同一个 `engine.resources` 创建渲染器和地形。局部 `maxBytes` 控制选页范围，全局 RAM 和 VRAM 由[共享预算](resources.md)独立约束。

```ts
const memory = engine.resources;
const renderer = new Renderer(device, format, { memory });
const hills = createTerrain(renderer, {
  memory,
  center: [0, 0],
  size: 128,
  height: (x, z) => Math.sin(x) + Math.cos(z),
});
```

- `createTerrain` 先为根页申请 RAM 再生成顶点。自定义源提供的 `initial` 在安装期间计费，外部长期缓存、解压工作区和网络副本需由来源自行登记。根页无法容纳时构造器抛出 `BudgetError`。
- 子页在启动加载前按声明的 `bytes` 占用 RAM，等待安装时继续计费。上传完成、丢弃或加载失败后归还。取消中的请求即使已从 `stats().pending` 移除，也会在共享 RAM 的 `pending` 中保留到加载函数结束。忽略取消且从不结束的加载器会持续占用预算。
- 余下 RAM 不够下一页时暂停派发，`budgetLimited` 增加一次，下一轮 `update` 再尝试。只有一页可用时也可以依次完成整组加载。网格 VRAM 只由渲染器申请，上传失败保留父页，查看 `stats().failed` 并在容量恢复后调用 `retry()`。释放的网格按 GPU 队列完成时间归还显存。
