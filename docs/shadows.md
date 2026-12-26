# 定向光虚拟阴影贴图

`@crystal/shadows` 把单个方向光的正交投影分成四叉树页。每个物理页占用深度纹理数组的一层。首帧绘制覆盖整个光照范围的根页，后续按接收阴影的片元反馈补充细节。适合光源稳定、少量物体移动的大场景。

```ts
import { Renderer } from "@crystal/renderer";
import { VirtualShadows } from "@crystal/shadows";

const shadow = new VirtualShadows({
  pageSize: 128,
  maxLevel: 5,
  capacity: 64,
  maxWrites: 8,
});
const renderer = new Renderer(device, format, {
  memory: engine.resources,
  shadow,
});

function draw(target, frame) {
  const encoder = device.createCommandEncoder();
  renderer.render(encoder, target, frame);
  device.queue.submit([encoder.finish()]);
}
```

常规帧循环直接调用 `draw`，下一帧会异步读取先前已提交的反馈。离线截图可在每次提交后执行 `await shadow.collect()`，再渲染下一帧。若当前没有待处理的拷贝，`collect()` 等待最近一次已启动的读取，未启动过读取时直接返回。第一次读取只能得到请求，实际细化发生在后续渲染。页池不足时允许长期回退，无需等待所有请求达到最高层。不同视图同时渲染需各自持有实例，`renderer.destroy()` 会释放其资源。

## 预算与画质

| 选项        | 默认 | 含义                                                                     |
| ----------- | ---- | ------------------------------------------------------------------------ |
| `pageSize`  | 128  | 每页有效边长，整数且至少 4。四周各增加两像素保护边                       |
| `maxLevel`  | 5    | 层级为 0 到 10。理论最细分辨率为每边 `pageSize × 2^maxLevel`             |
| `capacity`  | 64   | 物理层数，包含根页。默认不超过四叉树页数，最大值还受设备纹理数组层数限制 |
| `maxWrites` | 8    | 每帧最多重画的页数，至少 1。变动时先确保根页更新                         |
| `snapLevel` | 省略 | 移动投影时对齐到这一层的页网格，整数且在 1 到 `maxLevel` 之间            |

默认最细分辨率为每边 4096。深度数组用 `depth32float`，显存估算为 `4 × capacity × (pageSize + 4)²` 字节，默认约 4.25 MiB。另有每个槽位一个按设备要求对齐的投影常量、[页表和反馈缓冲](pages.md)。每个投影实例为上次矩阵保留 64 字节 RAM。变更批次大小时要预留新旧历史短暂共存的空间。上述载荷通过渲染器传入的[预算](resources.md)计费，驱动开销和 JS 元数据另计。超限会抛出 `BudgetError`。

框选范围由 `environment.shadowCenter` 和 `shadowRadius` 决定。XY 各覆盖中心两侧一个半径，Z 各覆盖两个半径。扩大半径会降低世界空间采样密度和深度精度。先紧贴投影区域设置范围，再以 `environment.shadowBias` 调整归一化深度偏移，过大会使阴影脱离表面。精细页仅改变 XY 投影，所有层共享反向 Z 范围。朝向光源一侧为 1，背离光源一侧为 0。每次重绘将物理页清为 0，用 `greater` 写入最近投影面，再用 `greater-equal` 比较带正偏移的接收深度。空白页和相等深度均透光，较远的接收点被遮挡。

## 大场景与移动相机

对于跨度约 32 公里的地面，可以从以下配置开始。假设世界单位是米，光源投影的有效宽度为 32768 米，最细层级的每页覆盖 32 米，纹素宽度为 0.125 米。实际质量取决于相机位置、可见接收面和页池预算。

```ts
const shadow = new VirtualShadows({
  pageSize: 256,
  maxLevel: 10,
  capacity: 64,
  maxWrites: 8,
  snapLevel: 4,
});
const environment = {
  shadowRadius: 16384,
  shadowCenter: camera.position,
};
```

- 可覆盖整张地图时优先固定投影中心并省略 `snapLevel`。细页分布始终跟随相机。投影轴随太阳方向旋转，若要覆盖边长 32768 米的正方形全部角落，半径应至少容纳投影后的半对角线、地形高差和边缘淡出区。
- 需要移动光源体积时指定 `snapLevel`。横纵方向按光源空间网格对齐，以上配置每格 2048 米。跨格只改写重叠物理页的映射和已收到的请求。落在体积外或未对齐的旧页会失效，根页重新绘制。深度中心按一个半径量化，跨越深度边界时全部重绘。留出半格和半个半径的覆盖余量。变化中的太阳方向无法安全复用旧投影。
- 虚拟阴影的默认归一化接收偏移为 `min(0.00035, 0.25 / 最细分辨率)`。手动设置 `environment.shadowBias` 会覆盖它。网格着色器按实际驻留层级和接收平面斜率校正每个过滤采样点，减少大范围斜坡的自阴影条纹。
- 只用细分地表接收阴影时设置 `castShadow: false`。稳定山脊和地形分块可使用[固定地形代理](clipmap.md#让山脊持续投影)或 `shadowOnly: true` 单独投影，避免随相机逐帧变形的整个裁剪图让全页失效。每块使用紧包围盒和稳定批次标识。很小的几何宜合批，过多批次会增加绘制开销。

## 请求和重画

1. 渲染图按 `Cull → Shadow → Forward` 执行。GPU 先对相机和光源视锥分别剔除实例。重画一页时用该页的投影常量变换光源裁剪坐标，复用同一组光源可见实例和索引间接绘制参数。画外的投影物仍可产生阴影。细页会跳过与页及保护边不相交的投影批次，命中批次内仍使用同一组 GPU 剔除结果。`maxWrites` 可限制这部分开销。
2. 片元按相机与接收点在光源空间三个方向的距离请求页，距离每翻倍可降低一级，近处上限为 `maxLevel`。反馈最低请求层是 `min(4, maxLevel)`，CPU 在预算紧张时仍可合并到更粗的层。找不到细页时沿祖先向上查找，最终到达常驻根页。每页额外绘制保护边，使用 [WGSL 深度数组比较采样](https://www.w3.org/TR/WGSL/#texturesamplecomparelevel) 做 3×3 邻域深度比较过滤（PCF），减少同层页边接缝。
3. CPU 根据最近完成的 GPU 反馈分配页槽。页池不足时以各层页宽为单位比较距离，先将远处分支合并到父层，再按与相机投影点的距离从近到远重画。仍未命中的区域使用已有祖先。当两个读回槽都忙时，页表保留 GPU 上的请求位，调度器沿用最近一次有效结果。在途读回仍能更新调度，`collect()` 等待最近一次实际拷贝。成功读回空请求才会停止请求细页。
4. CPU 先按批次对象匹配历史，加载或卸载相邻分区不会迫使未动批次整体失效。随后比较当前模型矩阵和上次快照，把新增、移除或移动物体的新旧包围盒投影到光源空间，清除与其及保护边相交的页。未能及时重画的脏页立即取消映射。批次移动后应递增 `revision`，省略版本时逐实例检查。[动态网格](renderer.md#动态网格)的变形版本独立检查，姿势改变后同时标记新旧包围盒，即使实例矩阵保持不变。包围盒越松，额外重画越多，见 [Epic 的缓存失效说明](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine#managingcacheinvalidations)。
5. 光源方向、深度中心或半径改变时清空映射和旧请求。仅发生横纵对齐平移时复用重叠页。投影重置会丢弃过期的异步结果。若上次拷贝因繁忙或放弃提交而未清除 GPU 请求位，会在新投影绘制前单独提交一次清零命令。只改变相机、光色或接收偏移时可以复用深度。[引擎或受管提交](engine.md#一帧的约束)在同步中止时会自动失效。若宿主自行放弃了裸编码器中的帧，或有渲染器无法观察的变化，应在下一帧前调用 `shadow.invalidate()`。每次编码下一帧前都要先提交上一帧。`frame.shadows = false` 跳过阴影绘制、采样和反馈，保留现有资源。

更换裁切材质或底色视图会令相关页失效。原地更新纹理内容后调用 `batch.pbr?.invalidateMask()`，所有共享材质的投影物都会在下一次绘制时重新检查。

## 观测与限制

`shadow.stats()` 在渲染器持有该插件时可用。以下数值按最近启用阴影的帧或最近完成的异步反馈报告。

- `resident`、`capacity`、`levels` 和 `maxResidentLevel` 表示驻留数、物理容量、各级驻留数和最细驻留层级。`ram`、`vram` 是页表、投影数据和投影物历史的字节数，网格由渲染器单独计费。
- `draws` 和 `culled` 统计本帧脏页发出的投影批次和剔除的批次。投影平移后 `remapped` 统计移交到新映射的物理页数，随后仍可能因投影物变化失效。
- `writes`、`invalidated`、`requests`、`hits` 表示本轮写入、失效、调度请求和命中数。请求包含保留的根页。
- `feedback` 是最近读回的不重复页数，`fallback` 是其中尚未直接映射的页数。它们无法衡量逐像素误差。
- `updates`、`evictions`、`skippedReadbacks` 和 `feedbackErrors` 累计统计写入、淘汰、跳过读回及读取失败。

`shadow.probe([x, y, z])` 根据最近的有效投影查询世界坐标处的 `inside`。体积内返回物理槽 `slot`、页号 `id`、层级 `level` 和世界单位纹素宽度 `texelSize`。该查询不触发 GPU 读回，也不保证此处被镜头看见。尚未绘制根页或已显式失效时查询会报错。`shadow.setWriteBudget(n)` 随时调整每帧重画上限，保留页池和缓存。

可选入口 `@crystal/shadows/agent` 提供 `catalog.install(shadowOperations(shadow))`。读权限可使用 `shadows.stats` 和 `shadows.probe({ position })`，写权限可使用 `shadows.budget({ maxWrites })` 和 `shadows.invalidate`。不注册时无需加载智能体包。

当前只支持一盏定向光和一组有界正交投影，未实现点光源、球形面积光、多组独立级联投影或半透明投影。[裁切材质](renderer.md#法线与裁切)按底色透明度、独立顶点透明度和遮罩丢弃片元，颜色与发光不改变轮廓。层级切换可能引起锐度跳变，快速运动或持续改变光源时可能只剩根页。需要支持片元存储写入、深度纹理数组比较采样与动态常量偏移的设备。

`pnpm test:gpu` 读取实际像素，验证光源近远裁剪、重叠投影面的深度顺序、空白纹素、偏移方向、画外投影、根页与中间层回退、静止复用、新旧位置重画、移除投影物、光源改变、逐帧写入限制、MSAA 自动反馈、预算恢复及释放。同步连续提交三帧可让两个读回槽同时繁忙。压力测试验证在途请求能细化页面，并覆盖真实空请求、光源切换、放弃提交、手动失效和卸载后重新挂载。细页测试还与同等有效分辨率的整张深度图比较。

对不参与投影的动态细节可设置 `Batch.castShadow = false`。对象仍参与主相机剔除和着色，也可以接收阴影。这样飘落的树叶、发光粒子等装饰物在移动时不会让阴影页反复失效。重新开启投影会更新相应区域。
