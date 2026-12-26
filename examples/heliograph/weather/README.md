# 区域天气

[航线](../survey/route.ts)横穿五个局部气候区。每个区使用[同一组体积形状](../../../docs/volumes.md)和世界坐标。进入和离开由研究机上的 ECS 探针触发。相机按自身位置采样以保持过场连续，雾则沿视线积分，即使相机在区外也能看到区域中的雾。航线结算和碰撞由固定步更新，不取决于图像采样。

| 地区   | 空气和能见度                   | 查询点，单位为米     |
| ------ | ------------------------------ | -------------------- |
| 盐湖   | 低空盐雾和浅色散射             | [3000, 30, 2200]     |
| 鸣沙海 | 沙尘消光、沿地面流动的沙幕     | [11712, 132, 12544]  |
| 风暴脊 | 加厚积雨云、灰蓝雨幕和云影     | [12804, 1928, -1552] |
| 风门峡 | 随河谷伸展的水雾               | [-7700, 220, 5700]   |
| 矿区   | 斗轮切削处与堆料机下料点的粉尘 | [-8620, 165, -5350]  |

启动后可在浏览器控制台调用 `await crystal.invoke("survey.weather", { position: [11712, 132, 12544] })`。不传 `position` 时使用研究机的位置。开启调试权限后，`volumes.list` 列出世界空间边界，`volumes.sample` 返回该点的贡献者。`stage.fog.sample` 在提交后按像素块和切片读取散射与透射。

风暴脊云底 2090 米，云层厚 4200 米。[云影](../../../docs/sky.md)与空中云体共用风向和形态。[三维密度场](../../../docs/fog.md)随游戏时间平移，冻结帧时不会自行前进。远处雨幕用参与介质近似。飞行物理不模拟风切变。

## 时段和天气

起飞页和暂停页的时段、气象按钮可点按。键盘用 N 和 B 轮换。预设与自动巡航、手动飞行和委托互相独立，X 同时重置两项。智能体通过 `survey.input` 发送同样的动作，回放保存操作发生的时刻。

```js
await crystal.invoke("survey.input", { action: { type: "sun", preset: "night" } });
await crystal.invoke("survey.input", { action: { type: "weather", preset: "rain" } });
await crystal.invoke("game.step", { count: 180 });
await crystal.invoke("survey.weather", {});
```

- 时段按 `golden → dusk → night → dawn → noon → cycle` 轮换，依次为 17 时、18 时、午夜、日出后约 7 分钟、正午和连续运转。连续运转从当前时刻开始，四分钟一昼夜。指定时段后沿较短的弧线移动三秒。太阳和月球沿美术设定的路径运动，不用作真实星历。全食镜头固定对准太阳，结束后回自由飞行恢复选择的时段。
- 气象按 `local → clear → rain → mist → dust` 轮换。默认沿航线采样，手动选择可让全区转晴、降雨、起雾或扬沙。两秒内渐变，中途改选从当前混合比例继续。岸边水汽和矿场扬尘等局部体积保留。雷击只发生在风暴脊附近，超过 6.9 千米后不再闪光。已经发出的声波仍能抵达飞机。
- 不传 `preset` 就轮到下一项。`survey.weather` 的 `hour` 是小数小时，`sun` 和 `weather` 表示所选模式，`daylight` 和 `blend` 是两条过渡各自的完成比例。暂停重绘不会让时间前进。
- 午夜时[烘焙间接光](../../../docs/lightmap.md)降至日间的 14%，机库和灯塔照明接手。太阳站不会因天黑而展开日食传感器。

## 夜航

入夜后，北面出现随时间移动的[高空光帘](../../../docs/sky.md#加入高空发光层)。机坪按 N 两次，等待三秒，再按 Enter 沿湖起飞。按 H 隐藏界面，用鼠标或手指向上环视。按 B 切换晴朗可以看见更完整的弧带。它与天际云和镜面反光共享全景。环境探针每半秒才刷新一次，低飞时水面反射还受波浪、粗糙度和屏幕空间反射影响。

- 用 `stage.sky.stats` 查看 `hasLayer`、`upper` 和图层版本。用 `stage.aurora.stats` 读取通量和天空纹理的生成次数、尺寸、显存与积分参数。
- 用 `stage.aurora.set` 传入 `{ heading: 0.4, speed: 0.7, steps: 48 }` 改变弧带角度、速度和质量。用 `stage.sky.set` 传入 `{ upper: 0 }` 关闭发光，传入空对象撤回天气覆盖。这些开发调节不写入玩家录像。暂停时用 `gpu.sample` 重绘。
- 启动时用 `?aurora=off` 省去约 15.47 MiB 资源与对应调参入口。也可组合 `?bounce=off&reflections=sky&rain=off&aurora=off&lightning=off`，已验证雨夜下可以读取 `survey.stats` 并继续飞行。

## 近景降雨

在风暴脊体积内，风吹动的[三维雨场](../../../docs/effects.md#跟随视点的三维雨场)会在相机附近绘制 16,384 条雨线。计算着色器按下落、侧风和相对运动生成顶点，沿途的飞机和建筑参与深度遮挡。它不检测室内屋顶，不会为每一滴水创建物理实体。显存预留 3.375 MiB 的网格和 192 字节参数。离开雨区后跳过计算与绘制，保留这块存储供下次穿越。

`survey.stats` 中的 `weather.rain` 提供容量、已执行的更新数和当帧是否启用。用 `?rain=off` 在启动时移除雨场，保留环境雾、云层和雨声。

停机坪、机身和雨线共用[逐帧材质参数](../../../docs/renderer.md)。四个分量依次为本地雨量、闪电强度、扬沙与风力。雨滴在机翼和玻璃的 UV 空间附着，停机坪的水膜则依照世界坐标分布。标线的水膜较薄。近景用[双层涟漪](../../../docs/water.md#地面积水的涟漪)改变水面法线，避免平铺一张水波动画。

![悬停时的电光和水膜反射](../../../docs/images/heliograph-liftoff.webp)

## 从闪电到雷声

一轮天气持续 42 秒。七个落点都取地形高度，每次放电按同一模拟时刻和种子生成一条主雷道、九条分支和六条次级分支。它们用 512 个四边形共用一个透明绘制批次。两盏点光照亮地表与雾，另一个[局部光源](../../../docs/sky.md#给云层添加局部光源)照亮云体。调低亮度后还能从[雷达背后](../../../docs/images/heliograph-strike.webp)看清轮廓和云底。

`weather.discharge` 记录放电，`weather.thunder` 在传播半径追上移动中的飞机时触发。传播使用每秒 343 米的固定速度，最远 6900 米。游戏没有模拟岩壁对声波的衍射。雨滴按左右声道分别合成。离线录像按 48 kHz 检查。

`survey.weather` 报告采样点的风力、各类天气的权重、模拟时间及当前的 `strike`。其中 `pending` 始终属于飞机，表示仍在传播范围内且未抵达的雷声数。`survey.stats` 的 `weather` 显示相机实际绘制的电弧强度、四边形和灯光数。开启系统减少动态效果或指定 `?lightning=off` 后，仍能收到气象事件。

![风暴脊云层与落雷位置](../../../docs/images/heliograph-charge.webp)

[观看独立的 2K 天空试验](https://github.com/the-loki/crystal/blob/71f69ea65002f42d470507d5c1fcbfa785f5ed20/video/heliograph-clouds.mp4) · [机位索引](https://github.com/the-loki/crystal/blob/71f69ea65002f42d470507d5c1fcbfa785f5ed20/video/heliograph-clouds.jpg) · [主游戏](../README.md)

![低云下的风暴脊](../../../docs/images/heliograph-gust.webp)
