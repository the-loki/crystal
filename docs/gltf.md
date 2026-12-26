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

调用 `await engine.unuse("exhibit")` 卸载。相机按原点附近的米制模型设置，导入保留源坐标和尺寸。动画没有内部时钟。需要让动作参与玩法时，将片段与时间存在 ECS 组件中，再读取并采样。重复绘制不会推进模拟步。

## 数据和生命周期

- `parseGLB(bytes, { scene?, memory? })` 同步返回 `ParsedGLB`，可在 Node 中使用。每项 `primitives` 保存 [MeshData](renderer.md)、材质和使用该图元的节点编号。`matrices[node]` 是列主序世界变换。基础色贴图位于 `material.image`，保留自有压缩字节、格式和尺寸。此步只检查文件头和范围，完整解码由浏览器执行。处理完调用 `destroy()`。
- `await loadGLB(bytes, { device, renderer, memory, scene? })` 解析并上传，返回 `LoadedGLB`。同一文件内，使用相同位置、法线、首组颜色、首组 UV 与索引访问器的图元共享网格，即使材质不同。实例引用节点矩阵。相同图片编号只解码和上传一次。不同调用单独拥有资源。
- 默认选择文件指定的场景，其次为场景 0。若未声明场景，使用所有根节点。传入 `scene` 可明确指定场景索引。遍历不递归，拒绝环、重复父节点和非法根。
- 两个接口均提供 `animations`、`sample(clipIndex, seconds)`、`reset()` 和 `destroy()`。动画列表给出名称和秒数。采样从初始变换重建世界矩阵，时间超出轨道时保持端点，循环由调用者控制。重置恢复初始姿势，已上传模型同时更新批次版本。成功销毁后停止使用返回的资源与视图。
- 传入同一个 [Memory](resources.md) 给导入器与渲染器。导入器预留 JSON 解析、动画、节点、转换后的顶点和索引、压缩图片、解码暂存与贴图。GPU 网格和绘制缓冲由渲染器登记。加载完成后释放网格与图片暂存。失败时清理此前成功的分配。先提交使用该模型的命令，再销毁模型，GPU 预留到队列完成后出账。宿主输入、JS 对象和浏览器解码器内部开销需要另计。

## 支持范围

| 数据                                                                                                                    | 支持与限制                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [容器与访问器](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)                                               | GLB 2.0、JSON 和单个内嵌 BIN、常规及交错访问器、显式偏移和步长。拒绝 URI（包括 data URI）、共享内存、稀疏访问器以及任何必要扩展。可选扩展只取核心格式中可用的回退数据。                                                                                                    |
| 几何                                                                                                                    | TRIANGLES，按顺序排列或 8、16、32 位无符号索引。位置和法线为浮点 VEC3。缺失法线时按面拆分顶点生成平面法线。TEXCOORD_0 与 COLOR_0 支持浮点或归一化无符号 8、16 位。颜色取线性 RGB，顶点遮蔽系数置 1。                                                                       |
| [材质](https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/Specification.adoc#metallic-roughness-material) | 仅 OPAQUE。保留基础色、金属度与粗糙度系数。PNG 或 JPEG 基础色图按 sRGB 纹理采样，乘以顶点色和基础色。当前渲染器使用双面不透明绘制、线性过滤、边缘钳制和单层贴图。忽略自定义采样器、切线、额外 UV、环境遮蔽、自发光、法线与金属粗糙度贴图。带透明或重复 UV 的模型需预处理。 |
| [节点与动画](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#animations)                                      | 保留矩阵或 TRS，按父节点乘局部矩阵组合。浮点关键帧支持平移、旋转、缩放，支持 STEP 和 LINEAR，旋转沿四元数最短弧插值。拒绝矩阵节点上的变换动画、三次样条、蒙皮和形变。动画只驱动节点，摄像机、灯光和碰撞体由游戏另行提供。                                                  |

## 资源上限与测试

以下是导入器的保护上限。项目可以用更小的共享预算限制总量。解析会按访问器范围和元素步长检查最后一个元素，展开前预留内存，解码图像前先查宽高。

- 文件 128 MiB，JSON 4 MiB。每个解析列表最多 65,536 项，单访问器最多 4,000,000 个元素。
- 选定场景至多 4,096 个图元、65,536 个图元实例，动画合计至多 4,096 条通道。几何与压缩图片暂存、节点和动画常驻数据两组分别限 192 MiB。
- 最多 128 张被引用的图片。每张压缩数据不超过 16 MiB，每边不超过 4,096 像素，总像素不超过 33,554,432。还受设备纹理尺寸限制。解码使用浏览器的 `createImageBitmap`，不接受动画 PNG。

`node --conditions=crystal --test 'packages/gltf/test/*.test.ts'` 使用自制字节验证数据、异常路径、动画与共享。执行 `pnpm test:gpu` 运行 Chromium 的真实上传和像素读回。测试自行生成 PNG 和 JPEG，并核对重复引用、预算失败与销毁后的资源计数。
