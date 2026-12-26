# Saltline · Windward Coast HUD

```ts
import { createHud } from "./hud/index.ts";

const hud = createHud(device, format, memory);
// 在后处理之后，使用最终目标的原生像素尺寸。
hud.draw(encoder, target, width, height, {
  session,
  drivers,
  car,
  time,
  paused,
  touch,
});
const action = hud.hit(pixelX, pixelY);
// 移除输入监听并卸载场景时释放。
hud.destroy();
```

`drivers` 按车辆下标排列，玩家在首位。转速、车速和挡位来自 `car` 的 Jolt 读数。首个物理步完成前可以省略它。速度表把米每秒换算成千米每小时，转速弧标尺为 0 到 7000 转每分钟。路线按真实道路中心线生成，横向适度放大。小地图上的车位和相邻车提示按道路里程与横向车道计算。

`time` 是模拟秒。暂停使用宿主的 `paused` 标记。界面读取比赛状态，不写世界，不持有独立时钟。按 H 隐藏桌面显示，触控模式仍保留进入暂停菜单的按钮。暂停页提供恢复显示的操作。

`hud.hit` 以最近一次绘制时的目标像素坐标返回 `HudAction` 或 `undefined`。浏览器事件坐标先减去画布左上角，再分别乘以实际绘制宽高与元素 CSS 宽高的比值。按指针编号跟踪各自的持续操作，离开、失焦和取消时清除输入。开始返回 `launch`，结算重试返回 `restart`，暂停与继续都返回 `pause`。触屏油门、刹车、左右方向、增压与手刹分别对应 `gas`、`brake`、`left`、`right`、`boost`、`handbrake`。

倒数灯与读数并排显示，避免遮挡起跑横幅。冲线时名次、时间和重赛按钮立即生效，排名随后淡入。横屏为结算镜头保留右半画面，竖屏将完整成绩表限制在上半画面。结算转场沿用冲线时的机位和视野，再绕车转向帆船赛。

图形使用 WebGPU 精灵、矢量弧和离屏字形图集。标题与读数采用手绘轮廓，缩小时按目标像素覆盖范围过滤。键盘说明及短标签采用系统字体，实际字宽随平台变化。初始化时申请图集，赛车过程中复用。独立测试的 252 次布局与状态切换在约 8.15 MiB RAM 峰值和 10.81 MiB VRAM 内完成，不含渲染目标。

- 根目录运行 `node --conditions=crystal --test 'examples/saltline/hud/test/*.test.ts'` 检查时钟、显示状态和命中区。
- 浏览器中运行 `await checkHud(device)`，入口为 `test/browser.ts`，验证真实 2K 与手机像素、抗锯齿边缘、批次数、隐藏状态及卸载。
