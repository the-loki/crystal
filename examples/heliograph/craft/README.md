# HELIOGRAPH · HR-07 无人科考机

机体以米为单位，长约 9.6 米，平飞翼展约 12 米。局部 +Y 向上、+Z 朝机头、+X 朝左翼。双涵道风扇、折叠翼尖、矢量喷口、扫描云台和滑橇由机身矩阵驱动。宿主负责飞行、碰撞、输入插值和任务状态。

## 接入

将 `craftSurfaceWGSL` 拼入视图的 `surfaceWGSL`。机体预留变体 1200–1249。模型、刻线、警示漆和编号均在本地生成。需要 `@crystal/geometry`、`@crystal/renderer` 和 `@crystal/resources`。

```ts
import { transform } from "@crystal/geometry";
import { createStandardView } from "@crystal/view/standard";
import { createCraft, craftSurfaceWGSL, gearClearance } from "./craft/index.ts";

const view = createStandardView(device, format, { surfaceWGSL: craftSurfaceWGSL });
const craft = createCraft(view.renderer);
const model = transform([0, groundHeight + gearClearance, 0]);
craft.update(model, {
  time: 0,
  throttle: 0,
  boost: 0,
  hover: 1,
  bank: 0,
  pitch: 0,
  scan: 0,
  gear: 1,
});
const batches = [...world, ...craft.batches];
view.render(encoder, target, { width, height, camera, batches, environment, shadows: true });

craft.destroy();
view.destroy();
```

绘制前调用 `update`，按列主序传入插值后的刚体矩阵。在水平地面完全放下起落架时，原点离地 `gearClearance` 米，约 1.85 米。倾斜地面需要宿主计算接触点。每帧复用同一批次，切镜和瞬移时重置视图的时序历史。

- `time` 为连续秒数。悬停风扇、信标和扫描灯使用同一时钟，暂停时保持当前值。
- `bank` 和 `pitch` 为弧度，用于翼尖、喷口和云台补偿。机身方向由矩阵决定。
- `throttle`、`boost`、`hover`、`scan`、`gear` 由宿主归一化到 0–1，依次调节推进器亮度、加力、悬停转换、扫描和起落架展开量。
- 指示灯和尾焰为自发光表面。环境探针可提供金属与光学窗口反射。透明罩关闭阴影投射。

## 资源与测试

每架机使用 39 个批次、67 个实例、14 个材质。上传 153,678 个三角形，顶点和索引共约 5.89 MiB。计入镜像和重复零件后为 225,528 个三角形。显存还包括实例、材质和运动历史。卸载时先移除批次，再调用可重复执行的 `destroy()`。构造失败会释放已上传资源。

在仓库根目录运行几何、活动关节、回收和 WebGPU 材质测试。

```sh
node --conditions=crystal --test 'examples/heliograph/craft/test/*.test.ts'
node examples/heliograph/craft/test/finish.browser.mjs
```
