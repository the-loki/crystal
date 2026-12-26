# GPU 驱动的虚拟几何

适合重复摆放的高密度静态网格。模型在构建时简化为一棵树，GPU 为每个实例和每个视图选出覆盖表面的节点，压紧可见簇并间接绘制。使用普通网格的项目不需要导入这个入口。

设计参考 [Epic 的虚拟几何说明](https://dev.epicgames.com/documentation/unreal-engine/nanite-virtualized-geometry-in-unreal-engine)和 [Karis 等人的 SIGGRAPH 报告](https://advances.realtimerendering.com/s2021/Karis_Nanite_SIGGRAPH_Advances_2021_final.pdf)。Crystal 独立实现了基于 WebGPU 的层级简化、屏幕误差选簇和按需流送。这里的二叉层级与硬件光栅化路径没有使用 UE 代码或资产格式，也没有实现其软件光栅器、可见性缓冲或完整分组 DAG。

## 准备几何

```sh
node --conditions=crystal scripts/pack-geometry.mjs examples/saltline/assets/cliff.glb.gz ./dist/cliff 1024
node --conditions=crystal scripts/verify-blocks.mjs examples/saltline/assets/cliff.glb.gz ./dist/cliff 1024
```

使用空的输出目录。编译器读取受信任的本地 GLB，保留每个图元的原始属性和叶页三角形。打包器先合并相同顶点，按字段重排后无损压缩。根页单独成块，后续同层兄弟页一起存储。输出的 `bytes` 和 `sha256` 是目录的字节数和 Base64 摘要，需随应用固定，校验脚本也接受这两个值，顺序为摘要在前、字节数在后。将 `.cgb` 文件原样部署为二进制，避免使用 `Content-Encoding: gzip`。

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
| `trim`   | 写   | 释放不用的页槽和解码块                                         |
