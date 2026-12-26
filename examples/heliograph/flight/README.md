# HR-07 飞行与碰撞

飞行状态只存于 ECS。`pilot` 接收输入，`flight` 提供遥测，`@crystal/physics` 的 `pose` 与 `previousPose` 保存刚体变换。游戏和 Jolt 以 60 Hz 一起推进。每次模拟步在 `update` 发出带角速度的 `velocity` 命令，`physics` 交给 Worker 完成求解，`late` 读取求解后的 `bodyVelocity` 并发出 `flightEvent`。

## 安装

```ts
const { id, physics, plugin, canWarp } = createFlight<Input>(engine.world, {
  heightAt,
  colliders,
  memory: engine.resources,
});
const solver = await createPhysicsWorker(new URL("./physics-worker.js", import.meta.url), {
  ...physics,
  memory: engine.resources,
});
engine.use(physicsSystem(solver)).use(plugin);
const controls = engine.world.require(id, pilot);
const state = engine.world.require(id, flight);
```

传入的 `colliders` 使用世界坐标中心、全尺寸和绕正 Y 轴的偏航角。将停机坪顶面放在 512.32 米。默认出生点为 `[2048, 512.32 + gearClearance, 8480]`，可用 `spawn` 修改。插件名为 `heliograph.flight`。安装失败时释放已经创建的资源，安装成功后由游戏统一释放。传送与死亡重置支持原地复用同一个控制组件。

| 输入       | 取值和作用                                                                |
| ---------- | ------------------------------------------------------------------------- |
| `throttle` | 0 至 1，对应 0 至 200 米每秒的目标水平速度                                |
| `turn`     | −1 至 1，正值右转。低速时作水平偏航，高速时向弯内侧倾                     |
| `pitch`    | −1 至 1，正值抬头                                                         |
| `lift`     | −1 至 1，正值上升。悬停时保持负值可缓降着陆                               |
| `hover`    | 初始为真，制动并悬停。前飞时设为假并给油门                                |
| `boost`    | 前飞时将目标速度提升至约 310 米每秒                                       |
| `assist`   | 初始为真，根据前方地形上抬并在陡峭地段降速                                |
| `reset`    | 一次性回到初始停机坪                                                      |
| `warp`     | 一次性定位到 `{position, heading}`，静止并切断插值历史。用 `canWarp` 预检 |

宿主的 `input` 系统可更新 `pilot`，让键盘、触摸、回放和智能体共用同一条输入路径。有效传送将控制恢复为初始状态。非法位置会被拒绝，且不会直接改变飞机姿态。可飞范围为 X、Z 各 ±16 公里，限高 5800 米。着陆和传送都保留起落架高度。水面允许低空悬停，持续下降会停在约 3.4 米。

在飞行插件之后的 `late` 读取 `events.read(flightEvent)`。事件的 `type` 为 `takeoff`、`land`、`scrape`、`crash`、`reset`、`warp` 或 `rejected`。位置单位为米，`speed`、`climb`、`impact` 分别为水平速度、垂直速度和碰撞导致的速度变化，单位为米每秒。`clearance` 是机身中心距地面、水面或下方平台的垂直距离。`throttle`、`boost`、`hover`、`gear` 都是 0 到 1 的动画权重。

朝向以北方 −Z 为零，正向右转。俯仰正值为抬头，侧倾正值为右翼下沉。所有角度单位为弧度。物理旋转已经包含 HR-07 模型朝向。在绘制时直接使用 `const {position,rotation}=interpolatePose(engine.world,id,alpha)` 和 `transform(position,rotation)`。

## 接触与取舍

机身使用连续碰撞检测的动态盒，着陆高度由起落架展开量的机械尺寸确定。飞行是易操控的速度控制模型，未模拟完整空气动力学。高速接触可能截短单步位移，轻擦和坠毁由 Jolt 解算后的剩余速度区分。坠毁后失去推力，刚体继续落地，直到重置或传送。辅助预测覆盖地形和水面，玩家仍需避让建筑。动态吊具等细小部件由各站点选择是否提供近似静态盒。

地形碰撞只保留以飞机为中心的九块 128 米方形地块。分块越界保留 8 米缓冲。每块从原始 8 米采样网格开始，中心与对角线高度相差达到 17 厘米时增加中心点，外边不引入新的顶点。海拔低于零的区域按水面处理。场站盒随相同的地块迁入或迁出。使用 `staticBody` 的碰撞体无需在每帧 Worker 快照中传输。

```sh
node --conditions=crystal --test 'examples/heliograph/flight/test/*.test.ts'
node examples/heliograph/flight/test/flight.browser.mjs
```

第一组检查起降、转弯、加速、贴水俯冲、擦碰、坠毁、复位、跨区传送和边界。第二组从仓库内的压缩地形载入真实高度，使用独立 Jolt Worker 从机场出发，经过湖心站并前往西部峡谷，最后检查碰撞体数量、模拟步及 RAM 回收。
