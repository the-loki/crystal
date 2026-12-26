# 风切海岸 · 海湾

```ts
import { createMarina, marinaSurfaceWGSL, seaHeight } from "./marina/index.ts";

const view = new SceneView(device, format, {
  memory,
  sky,
  indirect: probe,
  surfaceWGSL: carSurfaceWGSL + marinaSurfaceWGSL + coastSurfaceWGSL,
});
const marina = createMarina(view.renderer);
const batches = [...coastBatches, ...marina.batches, ...carBatches];

// time 使用游戏模拟秒，和绘制帧传入相同的值。
marina.update(time, camera.position);
view.render(encoder, target, { width, height, camera, batches, environment, time });

// 卸载时先移除批次，再释放网格和材质。
marina.destroy();
```

海面由宿主绘制，静水位为 Y = 0。可用 `seaHeight(x, z, time)` 采样起伏，最大振幅为 0.115 米。模型坐标为米，向海为 −X。两个栈桥分别从 `[-316, 0, 935]`、`[-237, 0, 1530]` 向西延伸，岸侧连接面约高出海面 0.55 米和 0.76 米。桥外游艇从 `[-264, 0, 557]` 附近向 +Z 起航。

## 运动与预算

每帧调用 `marina.update` 后，`marina.waterlines` 保存模拟时间和附近船只的水线。`createSea` 将它与海浪一起计算，按船身的实际位置、朝向、宽度和长度近似船底的局部遮光。水线在 252–361 米之间逐渐淡出，码头和远景船只共用海面网格。

- 42 米主游艇在相机距离达到 473 米时切换到简化轮廓。船队包含八艘航行帆船、四艘动力艇和十二艘港内停泊船。终点海湾另有一艘 62.4 米三桅帆船和三艘护航艇。三组弧形碳纤维帆桁分挂十五片帆，连续的日出纹章贯穿三面帆。六群海鸥的双翼独立绕躯干扑动。
- 场景只依赖模拟秒和相机世界坐标。跳转、重开或回放直接用相应时间再次 `update`。视图切镜或跳转时由宿主清空时域历史。船只按解析轨迹运动，不参加 Jolt 碰撞或比赛判定。
- 船身、海鸟、栈桥以变体 320 绘制。每个部件用独立的 U 区间选择面漆、金属、玻璃、木板或帆布。彩帆使用 321，泡沫使用透明变体 322。保留 320–339 供海湾使用。玻璃以反射近似，白沫沿船尾局部切线铺开，在急转弯中不保留历史水迹。
- 14 个共享网格及三个材质合计 14 个批次，顶点与索引约 4.12 MiB。实例按距离剔除，渲染器再按视锥剔除。批次数组及每个实例的矩阵保持引用稳定。创建中途超预算会回收已分配对象，`destroy()` 可重复调用。

在仓库根目录运行 `node --conditions=crystal --test 'examples/saltline/marina/test/*.test.ts'` 验证波高、航线间距、岸线位置、时序重放、资源回收和预算异常路径。
