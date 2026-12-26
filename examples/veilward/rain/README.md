# 雨幕遗庭 · 过境雷雨

```ts
import { createRain, rainSurfaceWGSL, skyFlash, thunder } from "./rain/index.ts";

// 与角色、建筑、峡谷、植被和战斗效果合并到 SceneView 的 surfaceWGSL。
const surfaces = [otherShaders, rainSurfaceWGSL].join("\n");
const rain = createRain(view.renderer, { device, memory });

const amount = 0.72;
const pulse = amount * skyFlash(time);
rain.update(eye, target, time, amount);
const batches = [...worldBatches, ...rain.batches, ...combat.batches];
view.render(encoder, targetView, { ...scene, time, batches });
```

- 时间取游戏秒数，`target` 是镜头看向的世界坐标。雨量限制在 0 到 1，取 0 关闭此批次。地面与岩石的基础湿润材质由建筑和峡谷提供。雨量会调整雨滴、涟漪、溅射、薄雾、萤火和闪电的密度或亮度。
- 闪电与雷声采用同一组确定的时刻。建议用上面的 `pulse` 给环境光和直射光分别增亮约 17% 和 12%，保持曝光稳定。首个波峰在第 326 步，雷声在第 459 步。每个 60 Hz 模拟步检测一次 `amount > 0 && thunder(tick / 60)`，由宿主决定是否发声。按左开右闭的单步区间触发，连续雷声间距超过 17 秒。重复采样相同时间仍会返回相同结果。
- 雨滴以世界网格中的落点和年龄计算轨迹。石板涟漪位于 y=0 平台上方，潭水涟漪在 y=−21 水面上方。落点按两个圆形场地和两条道路解析判断，未模拟树冠、角色和单块碎石对雨滴的阻挡。
- 天气使用 800 号材质与单一透明动态网格。容量 2688 个四边形，504 KiB 顶点缓存由 `memory` 记录，显存由渲染器计量。重复相同镜头、秒数与雨量时跳过上传。通过 `rain.stats` 可查看各类粒子计数、当前四边形数、容量、被舍弃的数量和最后一次更新的上传字节。先调用 `rain.destroy()`，再销毁视图。

独立验证命令为 `node --conditions=crystal --test 'examples/veilward/rain/test/*.test.ts'`。
