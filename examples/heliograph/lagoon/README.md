# L03 盐湖负荷站

观测站位于盆地东侧。由南向北沿两排橙色航标进场，最窄处保留 60 米宽的直通航线。目标 `lagoonSite` 位于 `[4500, 8, 2800]`，正下方是带刻度和双向编号的接收台。负荷上升时，西侧潮汐仪倾转，接收台向外发出一圈水波。东侧的双轮泵、输盐带、抓斗和六排蒸发池构成生产区。

## 接入

```ts
import { worldNoiseWGSL } from "@crystal/renderer";
import { waterWGSL } from "@crystal/water";
import { createLagoon, lagoonColliders, lagoonSite, lagoonSurfaceWGSL } from "./lagoon/index.ts";

const surfaceWGSL = () => ({
  functions: worldNoiseWGSL + waterWGSL,
  body: lagoonSurfaceWGSL,
});
const lagoon = createLagoon(renderer, heightAt);
const boxes = lagoonColliders();
const batches = lagoon.update(eye, seconds, active, craftPosition, 0.34);
```

创建视图时将 `surfaceWGSL` 与其余场景片段组合。所有片段合计只需声明一次 `worldNoiseWGSL` 和 `waterWGSL`。盐湖使用材质编号 1500 到 1510，未声明额外绑定组。第 3 组留给地形虚拟纹理。将地形批次排在湖区之前，让深度测试剔除陆地上的水面。传入渲染帧的时间与 `seconds` 一致，`active` 在 0 到 1 之间。复用返回的批次，结束时调用 `lagoon.destroy()`。

`lagoonColliders()` 返回 127 个静态矩形盒。中心和全尺寸以米计，偏航角绕世界 Y 轴，以弧度计。圆台用内接条形盒近似，弯曲塔臂分段拟合。旋转仪器使用中性位置的简化包络。细缆、活动抓斗、漂浮航标和灯具未参与刚体碰撞。固定结构投射太阳阴影，活动机构不逐帧刷新虚拟阴影页。

## 水面与成本

第五个参数 `wind` 表示归一化风浪强度，可在 0 到 1 之间调整。省略或设为 0 沿用原水面。0 至 0.16 之间平滑过渡到[定向波列](../../../docs/water.md)。可从 0.34 试调普通天气，0.78 试调大风。沿用实例材质中的一个标量，不重新上传网格，波高用于估计水下光程，静水面和碰撞面仍在零高程。

水面为连续的零高程网格，从盆地延伸到四周渐疏地形的边界。西侧窄河及入湖段按原图间距 8 米取样，开阔湖区采用 32 米列间距。构造时沿相邻水深列求坡度，使用顶点 UV 的两个分量存储梯度，不增加地形采样或顶点字节。岸线由实际地形深度决定。风浪开启时用坡度控制浪头推进的方向与碎浪范围。水波法线随像素覆盖率衰减，折射光程控制湖底透射与吸收。水下颜色和焦散由材质近似，不采样屏幕背面的物体。流速和高度决定尾迹，超过 26 米、倒放或瞬移会停止发泡。

河谷与盐湖使用不同的透射和散射颜色。西侧峡谷水偏绿，河流入湖后，泥沙带顺着下游弯道逐渐展宽。湖心水深，远看偏深蓝。盐滩的浅水透出淡色颗粒和随折射移动的焦散。色调取舍参考 [NASA 关于水中悬浮物与水色的介绍](https://pace.oceansciences.org/ocean_light.cgi)。这里用河道坐标、水深、坡度和噪声做近似，没有泥沙模拟。浮标、提水轮、近水尾迹和浪头共享随距离衰减的泡沫细节。

水下两米内的浅滩如果遇到深角，连接两侧水深更接近的对角线，避免把河槽插进平坦浅滩。当前高程图中有 171 个网格单元改用这一连法，所有风力下共用相同的顶点和索引。由此产生的局部水色修正也会出现在风力为零的岸边。

在仓库内的 `basin.bin.gz` 上，海面约 43 万个三角形，网格占 15.6 MB。全区共 45 个绘制批次，40 座航标共用网格。原生 2560 × 1440 实测创建湖区增加约 24.95 MB 显存，不含宿主视图、地形和屏幕效果。静态材质和网格在构造时上传一次。

## 验收

```sh
node --conditions=crystal --test 'examples/heliograph/lagoon/test/*.test.ts'
node examples/heliograph/lagoon/test/check.browser.mjs
```

浏览器测试使用本机 WebGPU，在虚拟纹理占用第 3 组的情况下，检查远角水面、尾迹方向、扫描前后像素、风力切换、河口色调、近岸白沫和释放结果。原生 2K 实拍使用 16 轮独立取景，依次验证了峡谷采样、交错波纹、主塔轮廓、远坐标噪声连续性、蒸发池、提水轮、吊车、浮标、近水泡沫、接收台刻度、机械细节和激活效果。以下视点相对于 `[4500, 0, 2800]`，垂直视场角以弧度计。

| 机位   | 眼点         | 目标          | 视场角 |
| ------ | ------------ | ------------- | ------ |
| 航道   | 60, 42, 398  | −65, 27, −24  | 0.93   |
| 扫描   | 3, 95, 94    | −5, 2, −14    | 1.08   |
| 抓斗   | 346, 46, −42 | 246, 32, −158 | 1.06   |
| 蒸发池 | 565, 229, 74 | 186, 0, −348  | 1.08   |
| 逆光   | −32, 29, 210 | −70, 30, −42  | 1.06   |

盐田色阶参考 [NASA 对墨西哥蒸发盐塘的观测](https://science.nasa.gov/earth/earth-observatory/evaporation-from-laguna-ojo-de-liebre-151104/)。水面多尺度斜率参考 [GPU Gems 水面模拟章节](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models)。场景模型、标识和材质均由程序生成。
