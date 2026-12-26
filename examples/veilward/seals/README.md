# 遗庭双门

前庭通道和长桥尽头使用同一组镂空翼闩。门轴位置取自 `temple/thresholds.ts`，对应世界坐标 Z = 16.4 和 33.1。琥珀锁芯离地 1.53 米。两侧门闩平移入柱，锁芯旋起后化为碎金，地面的浅光纹在门线前后各延伸 0.55 米。光带打开时亮起向前扫过的折线。

把 `sealSurfaceWGSL` 与其他场景表面着色代码拼在一起，保留变体 850–852。初始化和绘制示例使用宿主已有的渲染器、内存账户及模拟时间。

```ts
import { createSeals, sealSurfaceWGSL } from "./seals/index.ts";

const seals = createSeals(renderer, { memory });
function drawGates(eye: Vec3, time: number, first: number, second: number) {
  seals.update(eye, time, [first, second]);
  batches.push(...seals.batches);
}
```

- 前庭四名敌人全部阵亡时开始第一门的动画。桥上飞翼阵亡时开始第二门。宿主根据 ECS 中的击败时刻传入各门的线性进度 `Math.min(1, Math.max(0, (time - openedAt) / 0.85))`，未触发的门传 0。门闩、锁芯和粒子的缓动都由模块计算。60 Hz 下完整展开用 51 步。
- `eye` 用世界坐标。传给 `update` 和渲染帧的 `time` 使用同一模拟秒数，支持暂停、倒退重放和直接跳至结束。标题画面跳过提交。通行限制与敌人状态由玩法系统维护。
- `batches` 和 `stats` 原地更新。统计包含当前非空批次、提交实例、三角形、活跃碎金数和静态网格字节数。两门共用 526,056 字节网格，渲染器登记网格预算。每门预留 156 枚碎金与 4 个固定实例，矩阵共计 20,480 字节 RAM。双门闭锁时共 3 个非空批次，开启期间最多 4 个，两门全开后清空实例。场景退出时在渲染器前调用 `seals.destroy()`。
- 在仓库根目录执行 `node --conditions=crystal --test 'examples/veilward/seals/test/*.test.ts'`，验证门位和净空、各门独立退场、暂停与重放、双门同时开启的容量以及释放和预算失败回收。
