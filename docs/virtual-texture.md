# 虚拟纹理

`@crystal/virtual-texture` 在一张 WebGPU 纹理数组中保存有限个 RGBA8 物理页。每个片元请求一个细节层级，缺页时沿[页表](pages.md)回退。加载任务只生成需要的页，不要求在 RAM 中解码整个纹理。细节级别 0 表示完整纹理的缩略图，数值越大，细节越多。

```ts
import { VirtualTexture, proceduralTiles } from "@crystal/virtual-texture";
import { Renderer } from "@crystal/renderer";

const { device, format } = engine.surface;
const texture = new VirtualTexture(device, {
  source: proceduralTiles(128, (u, v, level) => [u * 255, v * 255, level * 30, 255]),
  memory: engine.resources,
  maxLevel: 7,
  capacity: 64,
  maxLoads: 4,
  maxUploads: 2,
});
const renderer = new Renderer(device, format, {
  memory: engine.resources,
  material: texture.binding,
  surfaceWGSL: "s.albedo *= virtualSample(uv, 7u).rgb;",
});
engine.use({
  name: "paged",
  systems: [],
  draw({ encoder, view, afterSubmit }) {
    texture.update();
    renderer.render(encoder, view, scene);
    const read = texture.capture(encoder);
    afterSubmit(() => {
      void read().catch(console.error);
    });
  },
  dispose() {
    renderer.destroy();
    texture.destroy();
  },
});
```

`scene` 中使用该纹理的批次指定 `surface: "custom"`。上例使用固定细节便于观察换页。对于按像素大小选择细节的着色器，在统一控制流中计算 UV 导数，再传给 `virtualSampleGrad(uv, dx, dy)`。采样范围为 [0,1]，支持线性过滤和 `rgba8unorm-srgb`。当前没有各向异性或跨层三线性过滤。

[引擎或受管提交](engine.md#一帧的约束)在同步中止时会归还本帧占用的读回槽。只有提交成功才应调用 `capture` 返回的读取函数。直接管理裸编码器时，请保证提交和读回配对。

## 内容来源与限制

- 自有资产实现 `TileSource`。提供 `tileSize`、同步 `root()` 和 `load({level,x,y},signal)`。返回含一圈边界的 RGBA8 数据，字节数为 `(tileSize + 2) ** 2 * 4`。相邻页的边界复制邻页内部像素，外缘钳制到图像边缘。网络加载应遵守取消信号及项目的来源白名单。
- 物理池固定计费，含常驻根页。示例的虚拟分辨率为 16384²，物理像素占 4,326,400 字节，另计页表、反馈、读回和传输。取消的任务在实际结束后才退还 RAM。
- `request(ids)` 可手工预取。反馈按较高细节优先，在同层按逆序编号处理。过量请求截断到可用槽数，其余采样继续回退。`update()` 仅传输已完成页，`settle()` 适合截图或离线测试。实时帧避免等待传输。
- `invalidate()` 取消请求、清空细节页和对应映射，保留根页。变更根图时重新创建纹理。`stats()` 提供容量、命中、缺页、失败与预算拒绝。通过 `retry()` 重试失败页。
- 通过 GPU 测试检查同一画面从根页细化为四页、交界处双线性连续、失效后恢复根页与卸载归零。另有竞争测试覆盖取消后重发和双读回缓冲繁忙时保留需求。

## 在运行中检查页表

通过 `@crystal/virtual-texture/agent` 的 `virtualTextureOperations(texture, "terrain.relief")` 给宿主注册操作。未启用调试的应用无需引入 Agent 子入口。

- `terrain.relief.stats` 只读，返回物理池、页表、传输、失败、淘汰和预算拒绝次数。
- `terrain.relief.probe` 需要调试权限。例如 `{"uv":[1,0.56],"level":3}` 会检查最右列，返回请求页编号 `requested` 以及实际页的 `id`、`level`、`x`、`y` 和 `slot`。没有对应细页时会逐级回退。坐标必须在闭区间 [0,1] 内。探测不会排队加载。
- 写操作 `terrain.relief.request` 用 `{"ids":[84,34]}` 这样的优先序列替换需求。编号必须在实际页表范围内，最多传入 128 个。编号由 `pageId(level,x,y)` 计算。传入空数组可取消需求。新一帧 GPU 反馈可以取代手工请求。
- `terrain.relief.settle` 等待已排队的传输并上传结果。预算不足或读取失败时查询返回的 `missing`、`denied` 和 `failed`。用 `retry` 重新请求失败页，或用 `invalidate` 只保留根页。以上三项需要写权限。
