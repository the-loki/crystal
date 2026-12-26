# RAM 和显存管理

每个引擎实例有一个 `engine.resources`。也可以独立使用 `@crystal/resources` 的 `Memory`。按字节分别限制 RAM 和估算的 VRAM，默认各 512 MiB，最后一次使用后保留 300 个渲染帧。项目可按目标设备指定更小的额度。浏览器的驱动内部开销、JS 对象、外部库堆和未登记的分配不在账内，不能据此推断设备物理空闲显存。

```ts
const engine = await createEngine(canvas, {
  memory: { ram: 128 * 1024 ** 2, vram: 256 * 1024 ** 2, idleFrames: 90 },
});
const pool = engine.resources;
const scratch = pool.asset({
  label: "tile staging",
  ram: 65536,
  create: () => new Uint8Array(65536),
});
const lease = scratch.acquire();
try {
  lease.value.fill(0);
} finally {
  lease.release();
}
```

同一个缓存对象的租约共享一份数据。最后一份租约释放后，分配才进入空闲队列。访问归还的租约会报错。淘汰时执行可选的 `dispose(value)`，再次获取会重建。不要在外部保存归还后的值。让源数据和上传后的副本分别持有租约，可独立淘汰其中一层。调用 `scratch.evict()` 仅尝试回收这一个对象，成功返回 `true`。还有租约、在途任务或已被回收时返回 `false`。

自有生命周期的对象用 `memory.reserve(label, {ram, vram})` 在分配前申请，初始化失败也要归还。释放后此类预留直接出账。

在提交使用 GPU 对象的命令后，将 `device.queue.onSubmittedWorkDone()` 返回的 Promise 传给 `release(after)`。等待队列完成期间继续计费。队列失败亦终止等待。原理见 [WebGPU 纹理销毁](https://www.w3.org/TR/webgpu/#texture-destruction)与[队列完成](https://www.w3.org/TR/webgpu/#dom-gpuqueue-onsubmittedworkdone)。`textureBytes(texture)` 按格式、块尺寸、样本数、层与 mip 链估算，3D 纹理深度随层级缩小。深度格式和驱动对齐会产生差异。

## 压力与观测

- 先检查不可淘汰的用量。即使清空缓存仍无法容纳的分配直接抛出 `BudgetError`，保留现有缓存。调用者可减小贴图、回退父页或等待队列。
- 容量不足时按最后释放顺序回收能缓解压力的空闲资源。帧开始时按年龄清理。单独使用时需要自行调用 `advance()`。关闭后停止新分配，已有持有者仍需归还，剩余记录可定位泄漏。
- `memory.usage()` 直接读取两层用量和累计峰值，返回 `{ ram: { used, peak }, vram: { used, peak } }`。它按常数时间生成快照，[帧诊断](engine.md#按帧检查性能)用它避免逐帧扫描分配表。
- `resources.status` 需 read 权限。每层均满足 `used = pinned + pending + idle`，同时报告峰值、上限、拒绝、各类淘汰次数与释放异常。
- `resources.list` 需 debug 权限。按分配编号分页，附带标签、引用和未完成任务计数。默认 32 条，每次最多 128 条。
- `resources.trim` 需 write 权限。空参数请求清空所有闲置资源。指定 `{ram:0}` 或 `{vram:0}` 可针对单层，返回实际剩余量。引用中和等待中的资源受保护。

默认使用者保留可调的项目策略。真实物理内存、系统回收策略和浏览器分配器的高水位需另外用平台分析工具核查。

## 画面诊断的临时开销

`engine.capture()` 在绘制前按帧尺寸检查预算。设行有效字节数为 `4 × width`，复制行距向上对齐到 256，最后一行只需有效字节。按 [WebGPU 纹理复制规则](https://www.w3.org/TR/webgpu/#abstract-opdef-validating-linear-texture-data) 算出暂存大小。VRAM 计入 GPU 缓冲，RAM 计入映射区域和去掉行填充的返回数组。输出交接之后，由调用者负责保留或释放返回数据。手工调用底层 `readPixels(device, texture, {x, y, width, height})` 时由调用者负责预算。

- `gpu.sample` 只复制一个像素。一行可省略行距，暂存缓冲只需 4 字节，RAM 预算为 8 字节。超出画布的请求在提交前被拒绝。
- `gpu.preview` 在 GPU 上用线性采样缩放当前纹理，缩小倍率较高时每个输出像素最多使用 16 次采样。在独立的 WebGPU 画布上生成 PNG，不分配原始全帧的读回缓冲。VRAM 按输出宽高乘 4 计费，编码、Blob 和 Base64 的 RAM 估算按 `6 × (宽 × 高 × 4 + 高 + 2048)` 预留。浏览器隐藏的交换链、编码器与驱动开销无法精确计量。
- 尺寸为 1024 × 512 的测试画布在 2 KiB 额外 VRAM、64 KiB 额外 RAM 的预算下可生成 32 × 16 的 PNG。超限、绘制报错和正常完成均检查预留记录是否归还。帧追踪可以查看生命周期峰值。

## 场景的资源所有权

`ResourceScope` 管理按相反顺序卸载的一组资源。用 `scope.own` 接管带有同步 `destroy()` 的对象，用 `scope.defer` 挂接解绑函数或归还预算的操作。只移交独占的资源，借用的设备和共享网格仍由原所有者管理。

```ts
import { ResourceScope } from "@crystal/resources";

const scene = await ResourceScope.load(async (scope) => {
  const texture = scope.own(await textures.decode(data, { width: 1024, height: 1024 }));
  const mesh = scope.own(renderer.createMesh(geometry));
  return { texture, mesh };
});
scene.destroy();
```

同步构造可使用 `ResourceScope.build`。回调返回一个新的可扩展对象，作用域为其添加 `destroy`。创建中途抛错或异步加载失败时，已接管的对象都会被释放。重复或重入销毁安全。单个清理函数失败仍会继续清理其它对象，多个错误通过 `AggregateError` 返回。销毁回调本身同步运行，GPU 退还预算可继续使用 `release(device.queue.onSubmittedWorkDone())`。已关闭作用域收到新资源会立即释放并报错。
