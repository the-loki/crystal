# GPU 驱动的虚拟几何

适合重复摆放的高密度静态网格。模型在构建时简化为一棵树，GPU 为每个实例和每个视图选出覆盖表面的节点，压紧可见簇并间接绘制。使用普通网格的项目不需要导入这个入口。

设计参考 [Epic 的虚拟几何说明](https://dev.epicgames.com/documentation/unreal-engine/nanite-virtualized-geometry-in-unreal-engine)和 [Karis 等人的 SIGGRAPH 报告](https://advances.realtimerendering.com/s2021/Karis_Nanite_SIGGRAPH_Advances_2021_final.pdf)。Crystal 独立实现了基于 WebGPU 的层级简化、屏幕误差选簇和按需流送。这里的二叉层级与硬件光栅化路径没有使用 UE 代码或资产格式，也没有实现其软件光栅器、可见性缓冲或完整分组 DAG。

## 准备几何

```sh
node --conditions=crystal scripts/pack-geometry.mjs examples/saltline/assets/cliff.glb.gz ./dist/cliff 1024
node --conditions=crystal scripts/verify-blocks.mjs examples/saltline/assets/cliff.glb.gz ./dist/cliff 1024
```

使用空的输出目录。编译器读取受信任的本地 GLB，保留每个图元的原始属性和叶页三角形。打包器先合并相同顶点，按字段重排后无损压缩。根页单独成块，后续同层兄弟页一起存储。输出的 `bytes` 和 `sha256` 是目录的字节数和 Base64 摘要，需随应用固定，校验脚本也接受这两个值，顺序为摘要在前、字节数在后。将 `.cgb` 文件原样部署为二进制，避免使用 `Content-Encoding: gzip`。

扫描文件有时会在相邻三角形上重复记录位置和 UV 完全相同、法线略有差异的顶点。对这类数据，可以给 `compileMesh` 传入 `weldNormalDegrees`，或在上述两个命令末尾加上允许的法线夹角，例如 `0.55`。默认值 0 保留原始数据。最大值为 5 度。只有位置、UV、颜色、透明度和切线一致的顶点才有机会共用第一条记录。法线必须非零，且与第一条记录的夹角在限值内。焊接后叶页保留原始三角形，法线允许在给定误差内变化。存在刻意设计的微小硬边或独立重叠表面时保留默认值。

```ts
import { openBlocks, type BlockSource } from "@crystal/streaming";
import { openVirtualMesh } from "@crystal/streaming/virtual";
import { ResourceScope, type Memory } from "@crystal/resources";

function cliffs(device: GPUDevice, memory: Memory, index: BlockSource) {
  return ResourceScope.load(async (scope) => {
    const archive = scope.own(
      await openBlocks(index, {
        memory,
        cacheBytes: 8 * 1024 ** 2,
        compressedBytes: 8 * 1024 ** 2,
      }),
    );
    const { manifest, read } = archive.parts[0];
    const mesh = scope.own(
      await openVirtualMesh(device, manifest, read, {
        memory,
        bytes: 24 * 1024 * 1024,
        errorPixels: 2,
        shadowErrorPixels: 2,
      }),
    );
    return { mesh, archive };
  });
}
```

`index.url` 指向同源的 `index.cgb`。网络读取省略凭据，禁止重定向，用浏览器 SRI 校验目录和块，并限制解压长度。也可以用 [compileMesh](cluster-cuts.md) 生成的目录和自定义 `MeshReader` 打开内存、文件或其他数据源。把 `mesh` 直接放到 `Batch.mesh`，设置实例数组和对应材质。多图元模型为每个图元各开一个网格，重复实例共享同一套几何。

## 控制下载与解码

`cacheBytes` 限制解码后的热块，默认 4 MiB。`compressedBytes` 限制通过校验的 gzip 块，默认 0。高速移动或同一模型的大量实例可能交替请求不同区域，解码缓存容不下时，可以保留压缩块来减少重复下载。代价是再次访问时要解压。两者均按需占用 RAM，同时服从[内存账本](resources.md)的空闲期限和压力淘汰。解压期间原始块的租约保持有效。

`archive.stats()` 的 `loads` 统计块下载尝试，`downloaded` 包含目录和收到的完整块字节数。`hits`、`compressedHits` 和 `joined` 分别表示复用解码块、重新解压和合并在途请求。两个缓存的当前载荷见 `cachedBytes` 和 `compressedBytes`。显式 `archive.trim()` 回收两层中的闲置内容。

## 每帧如何工作

- 渲染器输出独立的相机与光源可见实例列表。它们的计数直接驱动两次间接计算派发。每个线程测试一个节点，使用包围盒上最接近相机的投影 W、实例缩放和视图像素尺寸估算误差。阴影使用光源矩阵与阴影采样尺寸。
- 父节点误差不小于子节点，边界完整包含子节点。只有需要细化且两个子页都已驻留时才跳过父页。GPU 将被选中的页展开为每组最多 128 个三角形的绘制记录，尾组使用退化三角形补齐。相同批次每个视图只需一次间接绘制，虚拟阴影的每个脏页各执行一次阴影绘制。
- GPU 反馈在下一帧异步读取，所有视图按页取最高优先级，共享带上限的显存堆。始终保留根页。加载、失败和取消都以兄弟页为单位。优先复用已驻留页，空间不足时按需求和最近使用时间回收。若没有合适的连续区间，保留祖先覆盖。
- 堆上限 `bytes` 独立于层级表、可见列表和读回缓冲。内存账本还记录目录、暂存、解码缓存与读取中的内容。浏览器原生网络、解压和驱动内部开销不在账本内。`mesh.trim()` 释放空闲页槽，`archive.trim()` 清除闲置解码块。固定大小的 GPU 堆在销毁网格时归还。

## 观察与限制

`mesh.stats()` 返回最近一次完成的统计，`await mesh.collect()` 在命令提交后读取本帧反馈，`await mesh.idle()` 还会等待读取结束。新页从下一帧起参与绘制。用 `mesh.page(id)` 检查包围盒、误差、相机与阴影选中次数、请求优先级和驻留。用 `mesh.retry()` 重试失败的读取。相机和阴影的像素误差都能用 `mesh.configure(...)` 调整。像素阈值控制细化倾向，曲面误差来自采样，不能保证最终颜色误差上界。

当前所有节点的元数据常驻。每个可见实例扫描一遍目录，因此需控制每个图元的页数和每批实例数。骨骼变形、透明排序、按三角形剔除和离线构建之外的运行时拓扑变化不在这个入口的支持范围内。有关资源所有权、绑定与自定义绘制见[间接几何](indirect-geometry.md)。

## 开发者和智能体共用的检查入口

`mesh.configure({ display: "pages" })` 按几何页着色。`"meshlets"` 为每个最多 128 个三角形的绘制组赋色，`"residency"` 用琥珀色标出等待细化的父页、蓝色标出满足误差要求的粗页、绿色标出细节叶页。色彩参与场景材质与光照。恢复常规材质用 `"shaded"`。切换时调用 `view.reset()`，清除旧画面的时域历史。

通过 `@crystal/streaming/agent` 注册 `virtualMeshOperations(meshes, "stage.geometry", { archive, reset: () => view.reset() })`。操作按前缀发现，多个图元共享这组入口。

| 操作     | 权限 | 作用                                                           |
| -------- | ---- | -------------------------------------------------------------- |
| `stats`  | 读   | 收集最后提交的可见页数、三角形数、显存预算和下载统计           |
| `page`   | 调试 | 用从零开始的 `part` 和 `id` 检查一页的范围、误差和请求         |
| `set`    | 写   | 配置 `errorPixels`、`shadowErrorPixels` 或 `display`，重置历史 |
| `settle` | 写   | 等待本轮反馈触发的请求，下一帧使用新页                         |
| `retry`  | 写   | 重试失败的页组                                                 |
| `trim`   | 写   | 释放不用的页槽和闲置缓存块                                     |

## 两款游戏的实测

在[风切海岸](../examples/saltline/)的回放第 786 步隐藏界面与运动模糊，固定 2560×1440 原生分辨率。只有海岛与沿路的岩壁使用虚拟几何，其他对象保持原着色。左下图为每组最多 128 个三角形的绘制记录。

| 正常材质                                       | 几何页                                                          |
| ---------------------------------------------- | --------------------------------------------------------------- |
| ![沿海弯道](images/clusters-shaded.webp)       | ![可见几何页](images/clusters-pages.webp)                       |
| 绘制组                                         | 驻留与细节                                                      |
| ![同页的绘制组](images/clusters-meshlets.webp) | ![满足误差的蓝色粗页与绿色叶页](images/clusters-residency.webp) |

```sh
node scripts/profile.mjs --profile native --geometry compare
node scripts/profile.mjs --profile quality --geometry compare
```

图像与回放来自[同一版游戏](https://github.com/the-loki/crystal/tree/cb49d5fd952eecfb942887ee5b2d717c24d1588c)。按每个相机前 24 步逐步渲染，固定时间再积累 16 帧。三个档位用同样的抖动、输入和原生画布，对比编码 WebP 前的 RGB。海岸第 786 步相对全精度参考，经典档每通道 8 位绝对误差均值为 1.3982，虚拟几何为 0.3937。在这组取样的 10 个海岸和 11 个遗庭机位中，默认档的误差都更低。第 1050 步两者都不足 0.001，实际差异很小。误差只反映这些角度与全精度模型的差距。

性能另测。Chromium、NVIDIA Blackwell，60 帧预热，120 帧采样。每款游戏分别运行三个独立实例，依次是按实例距离选择的旧档位、默认虚拟几何和全精度 GLB。相机计数仅含被测的扫描模型，时间是整帧 GPU 时间戳中位数，包含场景和界面。不同硬件和负载下的结果会变化。

| 场景与模拟步             | 原生相机三角形数，首帧到末帧 | 原生 GPU ms | 质量档 GPU ms |
| ------------------------ | ---------------------------- | ----------- | ------------- |
| 风切海岸 1799–1919，经典 | 2,221,875 → 2,180,340        | 5.32        | 4.27          |
| 同路段，默认             | 1,306,356 → 1,037,458        | 4.62        | 3.69          |
| 同路段，全精度           | 38,793,216 → 16,625,664      | 8.43        | 7.71          |
| 雨幕遗庭 1052–1172，经典 | 77,936 → 59,509              | 4.43        | 3.41          |
| 同路段，默认             | 229,680 → 200,607            | 4.65        | 3.58          |
| 同路段，全精度           | 1,274,391 → 1,005,443        | 4.66        | 3.61          |

两款游戏将相机和阴影误差均设为 2 像素。风切海岸的默认路径换来更少的绘制，但峰值显存估算较经典档多 38.5 MiB。雨幕遗庭的旧档位积极省略远处岩石，默认档保留更多细节，GPU 时间略高。高密度模型有多个实例共享同一套页时，可能请求几乎整棵树。例如海岸这一段用到 901 页中的 899 页，下载 20 次共 7,272,564 字节，超过单个全精度 GLB 的 6,777,534 字节。

两个场景为单个网格保留不超过 40 MiB 的页堆，单个档案的解码与压缩缓存各限 8 MiB。选页优先级先决定谁能进入预算，再按父页顺序调度同块读取。原生海岸采样窗口内没有重复解码，两端相机和阴影也没有回退页。计数包含显式提交的几何，屏幕覆盖率与材质复杂度仍会影响实际时间。
