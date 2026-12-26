# 静态模型流送与山地远景

高密度静态模型可以直接使用 [GPU 选簇与分块读取](virtual-geometry.md)。本页介绍可在 CPU 上自定义选页的模型和地形接口。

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

## 把岩石、建筑等静态网格编译成页

离线将每个材质组整理为一个共享索引的 `MeshData`。编译器有独立入口，运行游戏只需加载目录和选中的页。

```ts
import { compileMesh } from "@crystal/streaming/compiler";

const { manifest, pages } = compileMesh(mesh, { leafTriangles: 2048 });
const directory = JSON.stringify(manifest);
const data = new Blob(pages);
```

将 `directory` 保存为 `cliff.json`，`data` 保存为 `cliff.bin`。也可以按顺序把每个 `pages[i]` 直接写入同一个二进制文件，页间不加填充。目录和载荷应使用同一个版本化 URL 前缀，避免旧缓存配上新目录。下面的例子要求同源服务器支持以原始字节偏移返回范围响应。

```ts
import { type MeshManifest, type MeshReader, openMesh } from "@crystal/streaming";

const directory = await fetch("/assets/v1/cliff.json");
if (!directory.ok) throw Error("Cannot load mesh directory");
const manifest: MeshManifest = await directory.json();
const read: MeshReader = async ({ offset, bytes }, signal) => {
  const range = `${offset}-${offset + bytes - 1}`;
  const response = await fetch("/assets/v1/cliff.bin", {
    headers: { Range: `bytes=${range}` },
    signal,
  });
  if (
    response.status !== 206 ||
    !response.headers.get("Content-Range")?.startsWith(`bytes ${range}/`)
  ) {
    throw Error("Expected the requested mesh range");
  }
  return new Uint8Array(await response.arrayBuffer());
};
const cliff = await openMesh(renderer, manifest, read, {
  memory: engine.resources,
  surface: "stone",
  instance: { model },
  maxBytes: 16 * 1024 * 1024,
  maxLoads: 8,
});

// Update before encoding a frame.
const batches = cliff.update({
  position: camera.position,
  viewProjection: camera.viewProjection,
  height: pixelHeight,
  fovY: 0.9,
  errorPixels: 4,
});
```

在不需要逐帧选择的机位，可以用 `await openMeshCut(renderer, manifest, read, { depth: 4, memory, signal })` 直接生成固定精度的网格。`depth` 从根页 0 起算，提前到达叶子的分支自动停止。不传深度就使用所有叶子。加载先为完整网格和最大单页申请暂存 RAM，逐页验证后重排索引，最后只上传一次。取消或损坏会释放暂存区。调用方负责销毁结果中的 `mesh`，可从 `triangles` 读取三角形数。[日冕荒原](../examples/heliograph/README.md) 的固定精度对照直接复用分块包。

`openMesh` 校验目录、申请根页 RAM、异步读取根页并返回普通 `GeometryStream`。传入的 `signal` 用于取消打开过程。后续子请求有独立信号，销毁时用 `cliff.destroy()` 取消。可把 `read` 换成文件或工作线程读取，每次返回字节数严格匹配且起始偏移四字节对齐的 `Uint8Array`。运行时还会检查索引、属性数值和顶点包围盒。文件来源、版本及内容完整性由资产管线负责。

- `instance.model` 为根实例的静态列主序仿射矩阵，省略 `instance` 使用单位矩阵。构造时复制矩阵，按世界包围盒选页，用线性部分最大伸长的上界放大误差。不同摆放各自开流，每条流独立驻留网格。可经 `batch` 传入贴图、PBR 参数或 `castShadow` 等共用选项，调用者负责贴图寿命。
- 版本 1 的 `manifest.pages` 以编号索引，0 为根。每条记录含 `offset/bytes`、顶点和三角数、原始模型局部包围盒、误差、子页编号。每页按小端依次写 12 个 float32 每顶点的主通道、可选的 4 个 float32 切线、可选的 1 个 float32 透明度，末尾每三角形 3 个本页 uint32 索引。可选通道由目录的 `tangents` 和 `vertexAlpha` 统一声明。
- `leafTriangles` 可取 4 到 65536，默认 2048。按质心跨度最长的轴二分整三角形，分割过偏时用中位数。自下而上合并后，尝试沿边把单一闭合扇区的顶点折叠至邻点。按局部面平面距离、边长和属性差选取，约束邻接、绕序、UV 朝向与三角形形状。没有可行折叠的精确子树合成一页。因此数值是分区目标，粗页和不可化简的叶页都可能更大。
- 分区边缘始终保留原始边和顶点属性。兄弟合并后才能简化内部接缝，且一组兄弟一起替换父级。对原始边一致、绕序一致的流形网格，相邻层级沿共享边逐点吻合。UV 接缝、硬边、开放轮廓和高连接度扇区限制化简率。逐面拆点的三角形集合可能只剩一张完整页。编译器不焊接、不修补原资产的 T 形接缝，也不验证全局自交。各层须使用相同变换及一致的顶点位移，当前范围为静态模型。
- 叶页误差为 0。每次 `a → b` 后，保留顶点的位移界为 `max(r[b], r[a] + |a-b|)`，页误差取折叠与子页中的最大值。该保守量约束原顶点沿折叠链的空间位移。它无法保证法线、材质、阴影或最终像素的偏差。阈值很小时应预留祖先页占用并核查 `budgetLimited`。
- 设计参考 [meshoptimizer 的边界约束](https://github.com/zeux/meshoptimizer#simplification)、[CGAL 的边折叠说明](https://doc.cgal.org/latest/Surface_mesh_simplification/index.html)和 [Garland 与 Heckbert 的平面误差工作](https://www.cs.cmu.edu/~garland/quadrics/)。此处直接计算局部平面距离，未实现完整二次误差矩阵优化。编译器用 TypeScript 实现，编译时持有各层未压缩载荷和临时拓扑表，建议在离线构建阶段运行。

### 实测取舍

取 [Poly Haven 的 Coastal Cliff 01](https://polyhaven.com/a/coastal_cliff_01) 1k glTF 几何，转换为 238,686 顶点、461,824 三角形的主通道网格。默认分区生成 663 页，其中 332 张为叶页。原始网格占 16,998,816 字节，未压缩层级包占 50,496,576 字节。选择性传输以额外存储和按页提交为代价。

Chromium WebGPU 的近景对照使用 1280 × 720、相机 `[-3,5,14]` 朝向 `[-3,4,0]`、垂直视角 0.9 弧度、4 像素阈值、石材程序表面、MSAA 和 2048 阴影图。通过本地 HTTP 范围读取，在 `settle` 后对比同机的全叶页画面。误差为整张图 RGB 三通道 8 位绝对差的均值，包含天空。全叶页参照关闭视锥选页限制，并强制细化。

| 选页预算 |   驻留字节 | 送绘三角形 | 送绘页 | GPU 相机可见页 | 平均差 |
| -------- | ---------: | ---------: | -----: | -------------: | -----: |
| 仅根页   |  1,090,200 |     19,918 |      1 |              1 |  14.64 |
| 8 MiB    |  8,382,000 |     68,530 |     28 |             24 |   3.05 |
| 16 MiB   | 16,704,444 |    163,940 |     85 |             71 |   0.12 |
| 64 MiB   | 18,284,580 |    169,506 |    102 |             88 |  0.007 |
| 全叶页   | 50,496,576 |    461,824 |    332 |             94 |      0 |

强制近景只用根页可见暗部条纹和轮廓细节丢失。数据只说明这一机位和材质的质量取舍，贴图、高光、镜头移动都会改变结果。仓库的 `pnpm test:gpu` 使用自生成波面测试父页、相邻混合层级、全细节、裁切视锥和缩减预算，逐像素检查覆盖并读取 GPU 实际可见实例数，无需下载岩壁资产。

## 选页、加载与回收

透视相机的 `fovY` 采用弧度，`height` 使用视口物理像素高度。投影误差近似为 `几何误差 × height / (2 × 最近距离 × tan(fovY / 2))`。最近距离从相机到页包围盒计算。超过 `errorPixels` 的簇按误差从大到小尝试细分，默认阈值 3 像素。可传入 WebGPU 列主序矩阵 `viewProjection`（裁剪深度 0 到 w）让视锥外的簇停止细化，保留粗页供阴影和其他视图使用。省略时向所有方向预取。最终相机和光源剔除仍由 GPU 执行。可参照 [Cesium 的层级选择说明](https://cesium.com/learn/cesium-native/ref-doc/selection-algorithm-details.html)理解屏幕空间误差与替换式细分。

1. 根页同步上传。细分前先为全部兄弟页预留预算，继续保有父页。只有全部子页安装成功才整体替换，加载途中仍绘制父页。
2. `maxBytes` 默认 8 MiB，覆盖计划内顶点、可选通道和索引的原始载荷，包含祖先和待载入的页面。渲染器的实例缓冲、辅助通道填充、驱动开销、目录、来源保留的 CPU 数据与传输中的副本另计。`maxLoads` 限制尚未结束的加载任务总数，默认 4。已发送取消信号但仍在运行的请求也占用槽位。
3. 加载成功的数据在下一次更新中安装。离开当前计划的网格释放并取消请求，迟到结果直接丢弃。共享预算中若有等待 GPU 完成的显存释放，上传受阻时会保留已计费的待安装页，暂停新请求，在下次更新时重新尝试。此时 `settle()` 可以先返回父页。其他失败也保留父页，调用 `retry()` 清除失败记录，在下一次更新中重试。
4. `stats()` 提供驻留页数 `resident`、载荷字节 `residentBytes`、计划字节 `reservedBytes`、当前请求数 `pending`、等待取消完成的请求数 `canceling`、待安装数 `ready`、失败原因 `failed`、送绘页 ID `selected`、累计释放数 `released` 和本轮预算阻止的细分数 `budgetLimited`。送绘规模看 `selectedTriangles` 和 `selectedBytes`，GPU 可见数另从 `renderer.readStats()` 取得。

通过 `@crystal/streaming/agent` 的 `geometryOperations(cliff, "rock")` 注册可选操作。`rock.stats` 需读权限，`rock.page` 需调试权限并接收字符串 `id`，返回驻留页的世界包围盒、误差、三角数及子编号。`rock.limits` 接收新的 `maxBytes` 或 `maxLoads`，`rock.retry` 清除失败记录。两者都需写权限，下一次 `update` 重新调度。也可直接调用 `page(id)`、`setLimits(...)` 和 `retry()`。

## 自定义几何源

`new GeometryStream(renderer, source, options)` 接受 `GeometrySource`。根元数据 `root` 对应同步提供的 `initial` 网格。`load(cluster, signal)` 异步返回同一模型坐标系中的 `MeshData`，可从文件、网络或工作线程获取。这里的 `signal` 是平台的 `AbortSignal`。加载器应响应取消并及时结束。内置 `terrainSource(options)` 在当前线程异步生成四叉树页面，计算昂贵时可替换其加载器。

每个簇有全局唯一的 `id`、`depth`、局部包围盒 `min/max`、局部误差 `error`、准确的全部顶点通道与索引总字节数 `bytes`，以及按需返回下一层的 `children()`。叶子返回空数组。内容生产方需保证每组子页可完整替换父页，边界兼容。自定义压缩格式需在加载器中完成解码。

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

## 单块地形或查询表

`withPackedBytes(entry, memory, consume, signal)` 处理不需要几何索引的单个 gzip 文件。`entry` 提供同源 URL、压缩字节数 `bytes`、解压字节数 `unpacked`、压缩数据的 Base64 SHA-256 `sha256`。可选的最后一个参数是中止信号。压缩数据最多 32 MiB，展开后最多 64 MiB。加载前在共享账本预留两者之和。下载不带身份信息，不跟随重定向，校验完整性和长度。异步处理函数结束后释放临时预算，异常或中止也会释放。

```ts
import { withPackedBytes } from "@crystal/streaming";

const bounds = await withPackedBytes(tile, memory, (bytes) => {
  let low = 255,
    high = 0;
  for (const sample of bytes) {
    low = Math.min(low, sample);
    high = Math.max(high, sample);
  }
  return { low, high };
});
```

回调接收到的是借用的字节数组。需要长期持有的高度场应另行登记内存，并在回调中复制或转换。多次调用不会共享请求。需要跨场景复用时可以由[资产租约](assets.md)托管结果。

### 重访时复用压缩文件

连续访问同一批文件时，用 `const cache = createPackedCache(memory, 6 * 1024 ** 2)` 创建场景私有缓存。用 `cache.read(entry, consume, signal)` 读取。每次都验证地址、摘要格式与长度。只缓存经过完整性校验和解压检查的压缩数据，以 SHA-256、压缩长度、展开长度共同寻址。展开缓冲每次重新分配，前一次调用修改过的内容不会影响下一次。并发的首次读取各自独立，不共用未验证的传输。

空闲条目受本地字节上限和共享的 RAM 预算、空闲帧数共同约束。调用 `cache.stats()` 检查字节、命中与淘汰。用 `trim()` 清理空闲数据，用 `destroy()` 结束缓存生命周期。已进入处理函数的样本保持有效，持有的预算在处理完成后归还。清理前发起的读取不会重新填充缓存。
