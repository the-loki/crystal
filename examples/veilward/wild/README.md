# 雨幕遗庭 · 雨林峡谷

```ts
import { createGrove, floraSurfaceWGSL } from "@crystal/flora";
import { createTemple, templeSurfaceWGSL } from "./temple/index.ts";
import { createWild, wildSurfaceWGSL } from "./wild/index.ts";

// 将三段和其余角色材质一起交给 SceneView 的 surfaceWGSL。
const surfaces = [templeSurfaceWGSL, wildSurfaceWGSL, floraSurfaceWGSL].join("\n");

const temple = createTemple(view.renderer, art, { device, memory });
const wild = createWild(view.renderer, art, { device, memory });
const grove = createGrove(view.renderer, [...temple.plants, ...wild.plants], {
  device,
  memory,
  wind: 0.38,
  detail: 0.78,
});

temple.update(eye, time);
wild.update(eye, time);
const batches = [...wild.batches, ...temple.batches, ...grove.update(eye, time)];
view.render(encoder, target, { ...scene, time, batches });
```

峡谷占用 750 至 757 号变体。调用前从 `templeAssets` 装入同一份材质库。远山和岩台由位置确定的噪声场生成，榕树和悬藤以面上的采样点为锚。出生点身后有一条坡地，两岸为陡崖。地形仅用于取景，玩法与碰撞仍按建筑的 y=0 区域计算。

- 水潭表面 y=−21。十处瀑布与潭面特效共用 `temple/falls.ts` 中的五对泄水口。每道瀑布的泡沫、波纹和薄雾在泄水口前方 3.8 米处展开。水纹、泡沫和飞沫在表面着色器中读取场景秒数，暂停时传入相同的 `time`。没有流体模拟或独立时钟。
- 每一视图在提交前调用 `wild.update(eye,time)`，根据观察距离选择六组近远景岩石。距离超过按尺寸设定的可见范围后移除实例。分档按距离直接切换，快速移动时轮廓可能轻微变化。仅切换档位或可见集合发生变化的批次会增加版本号。
- `wild.stats` 的 `bytes`、`triangles` 仅计自建几何。共享岩石的原始网格和贴图归 `art`，`rocks` 报告种植总量。默认模式下查看 `stage.geometry.stats` 中各网格的 `camera` 和 `shadow`。`nearRocks` 与 `farRocks` 只统计经典模式下的两个距离档。最终可见性由渲染器判定。`memory` 额外计量实例矩阵。植被由 `grove` 独立统计。
- 卸载时先销毁 `grove`、`wild`、`temple`，最后释放 `art` 与视图。材质库里的 GLB 网格不会被 `wild.destroy()` 释放。

## 灯光参考

原生 2560×1440 试拍使用天空与主光同向，方向 `[-0.611, 0.943, -0.365]`，直射色 `[4.812, 4.289, 3.651]`，环境色 `[0.216, 0.311, 0.319]`。环境探针强度 0.91，曝光 0.883，阴影尺寸 4096，半径 37.8 米，偏差 0.000114。辉光阈值 1.008，强度 0.12。

```ts
view.overrideFog({
  mode: "height",
  layers: [
    { density: 0.0101, falloff: 0.009 },
    { density: 0.007, height: -9, falloff: 0.14 },
  ],
  color: [0.097, 0.221, 0.229],
  sun: 0.09,
  distance: 215,
});
```

为观察瀑布落水和潭面泡沫，可临时在 `[23.58, -14.538, 40.234]` 看向 `[23.55, -19.13, 46.3]`，垂直视角 1.117 弧度。运行 `node --conditions=crystal --test 'examples/veilward/wild/test/*.test.ts'` 检查网格、通道净空、动静分档和预算回收。
