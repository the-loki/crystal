# 两地植被

`@crystal/flora` 是示例共享的静态种植模块。树干、枝条、叶片、花序、根系和裁片图案都由本目录代码生成，无外部图片与下载请求。

```ts
import { createGrove, floraSurfaceWGSL, type Plant } from "@crystal/flora";
import { Renderer } from "@crystal/renderer";

const renderer = new Renderer(device, format, {
  memory,
  surfaceWGSL: [otherSurfaceWGSL, floraSurfaceWGSL].join("\n"),
});
const plants: Plant[] = [
  { kind: "pine", position: [-5, 0, -1.5], height: 9.8 },
  { kind: "lavender", position: [2, 0, 1], height: 0.6, tint: [0.9, 1, 1] },
];
const grove = createGrove(renderer, plants, { device, memory, seed: 100, wind: 0.65 });
grove.update(camera.position, simulationSeconds);
const batches = [...otherBatches, ...grove.batches];
```

- 每株以米为单位，Y 轴朝上。`position` 对应主干底部或藤蔓的悬挂点，`height` 为正，`ivy` 向下生长。根尖略低于地表。可指定 Y 轴弧度 `yaw`、线性 RGB 乘色 `tint`。同一随机种子和输入顺序生成相同株形与摆向。推荐柏树 `cypress` 高 5–10 米、伞松 `pine` 8–13 米、海岸棕榈 `palm` 5–9 米、灌木 `shrub` 0.7–1.6 米、薰衣草 `lavender` 0.35–0.8 米、草 `grass` 0.09–0.47 米。雨林巨榕 `banyan` 12–22 米、蕨 `fern` 0.3–0.8 米、垂藤 `ivy` 1.5–4 米、苔藓 `moss` 0.07–0.2 米。
- 传入与渲染器相同的 `device` 和 `memory`，启用一张自绘的 1024² 纹理与 6 层 mip，共 5,591,040 字节显存。裁片用 0.39 透明度阈值，颜色和阴影共享裁切，保留深度写入。需支持 OffscreenCanvas 2D。不传设备时使用纯几何叶片，细节与三角形开销不同。渲染器管理网格和材质，全局预算还登记每株 64 字节矩阵、贴图绘制缓冲和纹理。临时建模数组、驱动和浏览器内部开销另计。每个种植区独立生成纹理和网格，优先将同场植物放在一起。
- `floraSurfaceWGSL` 保留变体 500–549，其他自定义材质需限制自身作用的变体。顶点包含局部遮蔽，叶背透光按法线、日照和视角近似。树形参考[意大利艾米利亚罗马涅大区的伞松资料](https://serviziambiente.regione.emilia-romagna.it/abacoalberi/dettaglio/pinus_pinea)、北卡罗来纳州立大学的[意大利柏树](https://plants.ces.ncsu.edu/plants/cupressus-sempervirens/)和[孟加拉榕](https://plants.ces.ncsu.edu/plants/ficus-benghalensis/)资料。
- 每次绘制前用相机坐标和模拟秒数更新一次。默认 `wind: 0` 静止，建议 0.4–0.9，范围 0–3。风使近中景实例沿高度轻微剪切，根部不动，叶影同步，远景保持静态。单株并无独立叶片骨骼。暂停时冻结秒数。时间变化会重传受风批次并可能令虚拟阴影缓存失效。
- `detail` 默认 1，统一乘到三个距离阈值。以株高 h 计，进入近景的距离为 max(2.6h, 3.5)，中景为 max(7h, 12)，远景为 max(50h, 35)，超过远景停止提交。退档有约 8.6% 距离缓冲，仍可见离散轮廓切换。按树种和档位分别实例化，GPU 再对相机和阴影各自剔除。返回的批次数组只代表当前视图，跨帧复用，反射等视图可共用主相机档位。
- 智能体可读 `grove.stats` 的总株数、近中远株数、跳过数量、批次数、提交三角形和纹理字节。按需用 `renderer.readStats().then(s => s.visibleByBatch)` 检查 GPU 实际可见数。卸载时先 `grove.destroy()` 再销毁渲染器。

## 实机审片

从仓库根目录执行 `node examples/flora/test/gallery.mjs`。用 `CHROMIUM_PATH` 指定 Chromium。脚本启动隔离的浏览器，向独立临时目录输出六张原始 PNG。验证裁片对叶影的影响、受风移动、预算失败、稳定复画、视锥剔除和显存归还。

近景棕榈小叶沿中脉折起，让斜看时的边缘保持厚度。树皮根据枝干 UV 的单像素覆盖范围，把采样不足的高频颗粒逐层过渡到仍清晰的沟纹。中远景薰衣草的每张裁片画成双穗和基叶，减少细花茎重叠，近景仍逐朵建模。

脚本还会执行 `test/motion.ts` 的反向 Z 测试。关闭多重采样和阴影，冻结在 22.5 秒，先验证两次静止复画逐像素相同，再将相机横移 15 次，每步 3.3–5.5 毫米。检查棕榈树干、树冠和中景薰衣草中绿色通道连续两次变化都至少 18 级、方向相反的像素。一个像素出现三次这种反转才计入异常数，另检查清晰边缘下限，防止整株消失或细节损失。

样例按 1440 × 900、RGBA8、4 倍 MSAA、曝光 1、阴影尺寸 2048 拍摄。天空用 `{ ...daylight, sunDirection: [-0.68, 0.58, 0.3], sunIntensity: 5.4 }`，主光方向同天空。阴影中心对准镜头目标，半径全景 16 米、特写 7.5 米，偏差 0.00025。试拍采用静止植被。

| 场景 | 直射色             | 环境色                | 雾色                  | 雾密度 |
| ---- | ------------------ | --------------------- | --------------------- | ------ |
| 海岸 | [4.54, 3.92, 2.83] | [0.277, 0.324, 0.415] | [0.39, 0.51, 0.62]    | 0.011  |
| 雨林 | [3.48, 3.11, 2.37] | [0.156, 0.241, 0.211] | [0.248, 0.393, 0.365] | 0.018  |

海岸用 9.8 米伞松压住左侧，右侧双棕榈一高一低，细柏和薰衣草沿弯曲小径组织纵深。相机从 [0.46, 1.73, 11.65] 看向 [0, 4.31, -2.1]，垂直视角 0.965 弧度。雨林用低机位从 [0.1, 2.02, 9] 看 [0.58, 4, -1]，视角 1.03 弧度，近景留出林间空隙看板根与垂藤。布局和试拍用地表材质见 `test/site.ts` 与 `test/browser.ts`。

本机 NVIDIA 浏览器实测，海岸 6,562 株、15 个植被批次、4,468 株 GPU 可见，雨林 6,543 株、17 个植被批次、4,149 株可见。两者静态复画的实例上传量均为零。日志的 Warm frame 为预热后连续提交 24 帧的平均 CPU 编码时间及等队列完成的均摊耗时，包含试拍地形和天空，不代表纯植被 GPU 耗时或其他机器的帧率。
