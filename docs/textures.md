# PBR 纹理与缩小过滤

`@crystal/textures` 按设备创建。可直接上传 RGBA8 字节或 `ImageBitmap`，也可按清单中的预期尺寸解码已验证来源的静态 PNG、JPEG 或 WebP。下面的 `asphalt` 和 `normal` 是调用者已取得的 Blob，贴图可在多个材质间复用。

```ts
import { Textures } from "@crystal/textures";

const textures = new Textures(device, { memory });
const albedo = await textures.decode(asphalt, { width: 1024, height: 1024, kind: "color" });
const tangent = await textures.decode(normal, { width: 1024, height: 1024, kind: "normal" });
const sampler = device.createSampler({
  addressModeU: "repeat",
  addressModeV: "repeat",
  minFilter: "linear",
  magFilter: "linear",
  mipmapFilter: "linear",
  maxAnisotropy: 8,
});
const pbr = renderer.createMaterial({ sampler, normalMap: tangent.view, normalScale: 0.65 });
const batch = { mesh, instances, albedoMap: albedo.view, pbr };
```

- `kind: "color"` 为默认，使用 sRGB 纹理。计算下一级时先线性化，积分后编码回 sRGB。法线贴图用 `normal`，按面积平均再恢复单位长度。ORM 和其他线性数据用 `data`。每级保留奇数边缘的正确面积权重。透明度按独立通道过滤。
- `mipmaps: false` 只存原始尺寸。使用 `textures.upload({ width, height, data }, options)` 可直接上传紧密排列的 RGBA8。传入的位图或数组由调用者管理。
- 绑定材质的 `sampler` 只影响表面贴图和阴影的透明度裁切。烘焙光照、BRDF 表和环境探针仍用各自的采样方式。未提供采样器时采用线性过滤、钳制到边缘。
- 每次解码前为压缩字节和预期解码缓冲保留 RAM，上传前按全部层级的载荷保留显存。浏览器内部开销未计入。解码后复核尺寸，调用方仍需在解码前验证资源清单和文件完整性。可传入 `signal` 取消安装。成功上传的贴图用 `image.destroy()` 逐张释放，或在使用者退出后调用 `textures.destroy()` 全部释放。
- `textures.inspect()` 返回数量、纹理总字节、已编译过滤器数量与销毁状态。经宿主的调试操作、[资源清单](resources.md)和[共享资产缓存](assets.md)按需检查。实机测试覆盖不同通道、非二次幂尺寸、颜色空间、预算和重复释放。

## 帧内更新

GPU 在帧内生成流场、反射或材质贴图时，可先调用一次 `prepareMipmaps(device, texture, "data")`，保存它返回的记录函数。在同一个编码器内，写入第零级并结束对应的通道后调用 `filter(encoder)`，再让下游通道读取完整的 mip 链。记录函数复用管线、视图和绑定组，不单独提交命令。调用方拥有纹理和提交时序。

纹理需要同时支持采样和渲染，单层、单采样的 2D 图像。可用线性 R / RG / RGBA 的 8 位归一化或 16 位浮点、BGRA8 以及 RGBA8 和 BGRA8 的 sRGB 格式。颜色空间由纹理格式决定，`normal` 额外执行法线归一化。替换纹理对象后要为新对象重新准备记录函数。每次都从原始层开始，下游只需读取第一级时可在创建纹理时将层数指定为 2。
