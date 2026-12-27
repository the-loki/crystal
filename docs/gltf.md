# 加载 GLB 场景

`@crystal/gltf` 是独立的 glTF 2.0 二进制导入器。应用提供本地 `ArrayBuffer` 或 `Uint8Array`，可以传入带偏移的子视图。模块不请求网络，也不读取文件系统。仅导入需要此功能的模块即可。

## 在引擎中安装

以下函数接收已经创建的引擎和一份 GLB 字节。示例给模型创建独立的渲染器。已有 3D 场景时，将 `model.batches` 追加到共享渲染器的一次绘制中，并保留该渲染器的所有权。

```ts
import type { Engine } from "@crystal/engine";
import { camera } from "@crystal/geometry";
import { loadGLB } from "@crystal/gltf";
import { Renderer } from "@crystal/renderer";

export async function installModel<Input>(engine: Engine<Input>, bytes: Uint8Array) {
  const { device, format } = engine.surface;
  const memory = engine.resources;
  const renderer = new Renderer(device, format, { memory });
  try {
    const model = await loadGLB(bytes, { device, renderer, memory });
    try {
      engine.use({
        name: "exhibit",
        systems: [],
        draw({ encoder, view, time, width, height }) {
          const clip = model.animations[0];
          if (clip?.duration) model.sample(0, time % clip.duration);
          const eye = camera({
            position: [0, 1, 4],
            target: [0, 0, 0],
            aspect: width / height,
          });
          renderer.render(encoder, view, {
            width,
            height,
            time,
            camera: eye,
            batches: model.batches,
          });
        },
        dispose() {
          model.destroy();
          renderer.destroy();
        },
      });
    } catch (error) {
      model.destroy();
      throw error;
    }
  } catch (error) {
    renderer.destroy();
    throw error;
  }
}
```

调用 `await engine.unuse("exhibit")` 卸载。相机按原点附近的米制模型设置，导入保留源坐标和尺寸。动画没有内部时钟。需要让动作参与玩法时，使用[固定步播放器](animation.md)读取输入、推进片段、混合姿势和发送事件。重复绘制不会推进模拟步。

## 数据和生命周期

- `parseGLB(bytes, { scene?, memory? })` 同步返回 `ParsedGLB`，可在 Node 中使用。每项 `primitives` 保存 [MeshData](renderer.md)、材质和使用该图元的节点编号。`matrices[node]` 是列主序世界变换。基础色贴图位于 `material.image`，保留自有压缩字节、格式和尺寸。此步只检查文件头和范围，完整解码由浏览器执行。处理完调用 `destroy()`。
- `await loadGLB(bytes, { device, renderer, memory, scene? })` 解析并上传，返回 `LoadedGLB`。同一文件内，使用相同位置、法线、切线、首组颜色、首组 UV、索引访问器以及相同蒙皮绑定的图元共享网格，即使材质不同。刚体实例引用节点矩阵。相同图片编号只解码和上传一次。相同材质编号也共享 `batch.pbr`，卸载时由模型一并销毁。不同调用单独拥有资源。
- 默认选择文件指定的场景，其次为场景 0。若未声明场景，使用所有根节点。传入 `scene` 可明确指定场景索引。遍历不递归，拒绝环、重复父节点和非法根。
- 两个接口均提供 `animations`、`sample(clipIndex, seconds)`、`blend(from, fromSeconds, to, toSeconds, weight)`、`reset()` 和 `destroy()`。动画列表给出名称和秒数。采样从初始变换重建世界矩阵，时间超出轨道时保持端点，循环由调用者控制。重置恢复初始姿势，已上传模型同时更新批次版本。成功销毁后停止使用返回的资源与视图。
- 传入同一个 [Memory](resources.md) 给导入器与渲染器。导入器预留 JSON 解析、动画、节点、转换后的顶点和索引、压缩图片、解码暂存与贴图。GPU 网格、材质常量和绘制缓冲由渲染器登记。加载完成后释放临时数据，CPU 蒙皮仍保留绑定网格和权重。失败时清理此前成功的分配。先提交使用该模型的命令，再销毁模型，GPU 预留到队列完成后出账。宿主输入、JS 对象和浏览器解码器内部开销需要另计。

## 骨架与关键帧

- 解析结果的 `primitives[i].mesh` 始终是绑定姿势的几何。带皮肤的图元另有 `skin`，包含每个顶点四个 `joints` 索引、归一化 `weights` 和共享的 `rig`。只处理 `JOINTS_0` 和 `WEIGHTS_0`，多组影响需在导出时烘焙为四个。索引使用无符号 8 或 16 位。权重使用浮点或归一化无符号 8、16 位，负值和全零会被拒绝。
- `model.skins` 列出所选场景使用的骨架，`rig.index` 为文件中的皮肤编号。`rig.joints[j]` 指向节点，`rig.palette` 按关节顺序连续保存列主序矩阵。按 [glTF 蒙皮规则](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#skins)，每个关节取节点世界矩阵乘逆绑定矩阵，缺省逆绑定为单位矩阵。蒙皮几何忽略网格节点变换，挂件可从 `model.nodeNames` 查找节点并读取 `model.matrices[node]`，再左乘角色实体的世界矩阵。
- 显式 `sample` 与 `blend` 都从初始姿势求值。混合权重在 0 至 1 之间，先混合节点局部平移、缩放和旋转，再传播到子节点。未写入的通道使用初始值。线性旋转和混合使用最短弧球面插值。[三次样条](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#appendix-c-interpolation)按关键帧时间差缩放输入、输出导数，旋转结果重新归一化。
- `loadGLB` 默认在 CPU 变形，需要渲染器支持 `createDynamicMesh`。从 `@crystal/gltf/gpu` 导入 `gpuSkin` 后可传入 `skinning: gpuSkin`，详见[后端选择与预算](animation.md#选择蒙皮后端)。自定义 `SkinBackend` 从绑定几何、权重和目标设备同步创建已处于当前姿势的 `{ mesh, update, destroy }`。输入只供初始化使用，需要常驻的数据由自定义实现自行复制和预留。后续 `update()` 读取同一 `rig.palette`，每次变形应通知动态网格刷新包围盒，`destroy()` 负责销毁网格和后端资源。

## 表面材质

`parseGLB` 将底色图放在 `material.image`，附加通道放在 `material.pbr`。上传后可直接绘制返回的批次，无需手动组装[渲染器材质](renderer.md#pbr-表面贴图)。自定义上传器需要实现 `createMesh`，包含附加通道的模型还需要 `createMaterial`。

- 底色与自发光图使用 sRGB 视图，法线、金属粗糙度和遮蔽图使用线性视图。相同图片用作多个通道时仍只有一张 GPU 纹理。
- [金属粗糙度贴图](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#metallic-roughness-material)按 G 粗糙、B 金属采样，分别乘以材质系数。仅在声明 `occlusionTexture` 时使用其 R 通道，可与金属粗糙度共用图片，也可独立设置。
- [法线贴图](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#additional-textures)使用 `normalTexture.scale`。有顶点法线时保留模型切线。缺失切线或按面补齐法线时，渲染器使用导数近似切线空间，不生成 MikkTSpace 切线。仅当同一网格的任一材质需要法线贴图切线或裁切或混合用的顶点透明度时，才额外上传顶点属性。
- 自发光等于 `emissiveFactor` 乘以线性自发光贴图。支持 [KHR_materials_emissive_strength](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_emissive_strength/README.md) 的非负强度系数，默认为 1。大于 1 的亮度可通过线性 HDR 进入[辉光](post.md)。
- [KHR_materials_clearcoat](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_clearcoat) 支持清漆权重与粗糙度两个标量，按格式规范各自缺省为 0。遇到清漆专用贴图时拒绝加载。
- BLEND 输出 [透明批次](renderer.md#玻璃和清漆)，底色图 A、基础色系数 A 和顶点色 A 的乘积决定覆盖率。加载器保留模型原始顺序。多个透明几何相叠时，请在绘制前按相机远近排序。
- [MASK](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#alpha-coverage) 以底色图 A、基础色系数 A 和顶点色 A 相乘，结果小于 `alphaCutoff` 时丢弃片元。默认阈值为 0.5，普通阴影与虚拟阴影采用相同规则。

## 支持范围

| 数据                                                                                                                    | 支持与限制                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [容器与访问器](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)                                               | GLB 2.0、JSON 和单个内嵌 BIN、常规及交错访问器、显式偏移和步长。拒绝 URI（包括 data URI）、共享内存、稀疏访问器以及不支持的必要扩展。未识别的可选扩展只取核心格式中可用的回退数据。                                                                              |
| 几何                                                                                                                    | TRIANGLES，按顺序排列或 8、16、32 位无符号索引。位置和法线为浮点 VEC3。缺失法线时按面拆分顶点生成平面法线。TEXCOORD_0 与 COLOR_0 支持浮点或归一化无符号 8、16 位。颜色取线性 RGB，A 单独保留用于裁切和混合，顶点遮蔽系数置 1。TANGENT 支持浮点 VEC4，手性为 ±1。 |
| [材质](https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/Specification.adoc#metallic-roughness-material) | 支持 OPAQUE、MASK 和 BLEND。拒绝使用其他 UV 集的贴图。按双面绘制，使用线性过滤、边缘钳制和单层 PNG 或 JPEG。忽略自定义采样器、单面剔除和纹理变换。依赖重复 UV 的模型需预处理。                                                                                   |
| [节点与动画](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#animations)                                      | 保留矩阵或 TRS，按父节点乘局部矩阵组合。平移、缩放采用浮点关键帧，旋转另支持归一化有符号和无符号的 8、16 位数据。支持 STEP、LINEAR 和 CUBICSPLINE。拒绝矩阵节点上的变换动画和形变目标。动画只驱动节点，摄像机、灯光和碰撞体由游戏另行提供。                      |

## 资源上限与测试

以下是导入器的保护上限。项目可以用更小的共享预算限制总量。解析会按访问器范围和元素步长检查最后一个元素，展开前预留内存，解码图像前先查宽高。

- 文件 128 MiB，JSON 4 MiB。每个解析列表最多 65,536 项，单访问器最多 4,000,000 个元素。
- 选定场景至多 4,096 个图元、65,536 个图元实例，动画合计至多 4,096 条通道。几何与压缩图片暂存、节点和动画常驻数据两组分别限 192 MiB。
- 最多 128 张被引用的图片。每张压缩数据不超过 16 MiB，每边不超过 4,096 像素，总像素不超过 33,554,432。还受设备纹理尺寸限制。解码使用浏览器的 `createImageBitmap`，不接受动画 PNG。

`node --conditions=crystal --test 'packages/content/gltf/test/*.test.ts'` 使用自制字节验证数据、异常路径、动画与共享。执行 `pnpm test:gpu` 运行 Chromium 的真实上传和像素读回。测试自行生成 PNG 和 JPEG，并核对重复引用、预算失败与销毁后的资源计数。
