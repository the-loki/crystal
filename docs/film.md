# 摄影机的电影调色

从 `@crystal/post/film` 导入 `FilmGrade`，创建[标准 3D 视图](view.md)时传入 `grade`。相机对场景线性 HDR 做白平衡、明暗和分离色调控制，在最终显示通道将其映射到 SDR。HUD 应在视图之后绘制。

```ts
import { FilmGrade } from "@crystal/post/film";
import { createStandardView } from "@crystal/view/standard";
import { viewOperations } from "@crystal/view/agent";

const { device, format } = engine.surface;
const grade = new FilmGrade({
  stops: 0.07,
  kelvin: 6670,
  toe: 0.74,
  shoulder: 0.37,
  saturation: 1.12,
  bleach: 0.53,
  shadows: [-0.1, 0.02, 0.1],
  highlights: [0.04, 0.025, -0.06],
});
const view = createStandardView(device, format, { memory: engine.resources, grade });
const operations = viewOperations(view, "camera");
```

`new SceneView(device, format, { grade })` 和 `new PostProcessor(device, format, { hdr: true, grade })` 也能使用同一模块。只处理 SDR 的处理器会拒绝调色，避免二次色调映射。省略 `grade` 即沿用[原来的显示曲线](post.md)。只导入基础入口的项目可以裁掉电影调色着色器。

## 如何调出需要的画面

先用曝光和白平衡定中间灰，再看暗部纹理与阳光反射，最后调整饱和度和分离色调。对比同一镜头时，可调用 `view.post.lockExposure(true)` 锁住已开启的自动曝光。

| 控制                    | 默认值    | 范围与效果                                                                     |
| ----------------------- | --------- | ------------------------------------------------------------------------------ |
| `stops`                 | 0         | −8 至 8 档。+1 让进入曲线的光量翻倍，保持辉光提取和直方图不变。                |
| `kelvin`                | 6500      | 4000 至 25000 K 的日光白平衡。值大使同一中性场景变暖。                         |
| `tint`                  | 0         | −1 至 1。负值偏绿，正值偏品红。                                                |
| `toe`                   | 0.5       | 0 至 1。减小可展开阴影，增大使深色更浓，黑点保持为零。                         |
| `shoulder`              | 0.5       | 0 至 1。增大使高光过渡更缓，保留更多亮度余量。                                 |
| `saturation`            | 1         | 0 至 2。和逐帧饱和度相乘，接近色域边缘时逐渐减弱额外增益。                     |
| `bleach`                | 0.5       | 0 至 1。控制明亮表面和光源接近白色的程度。设为 0 可保留调色后的线性 RGB 比例。 |
| `shadows`、`highlights` | [0, 0, 0] | 每通道 −1 至 1 档。独立改变阴影和亮部色调，按输入亮度归一化。                  |
| `vignette`              | 0         | 0 至 1。四角渐暗，和逐帧暗角的透过率相乘。                                     |
| `grain`                 | 0         | 0 至 1。对中间调施加细微单色颗粒，随输出像素位置确定，暂停重绘时保持稳定。     |

`grade.configure({ shoulder: 0.6 })` 只更新传入的字段，下一次绘制时生效。无效参数会让整次更新失败。用 `grade.inspect()` 读取当前只读配置，`grade.reset()` 恢复构造时的配置。不同镜头如需独立编辑，应分开创建实例。

## 在真实场景中校准

上例对应日间海岸。下表是对比原生 2560 × 1440 回放得到的起点，沿用场景本身的曝光、辉光和雾。先改变太阳位置、颜色与大气，再选用晨昏参数。调色本身不会移动太阳或改变阴影。

| 镜头     | stops | kelvin |   tint |  toe | shoulder | saturation | bleach | shadows               | highlights           |
| -------- | ----: | -----: | -----: | ---: | -------: | ---------: | -----: | --------------------- | -------------------- |
| 晨光     |  0.42 |   6230 | −0.025 | 0.54 |     0.49 |       1.04 |   0.57 | [−0.12, 0.035, 0.15]  | [0.01, 0.035, −0.09] |
| 落日     |  0.29 |   6490 |  0.025 | 0.57 |     0.39 |       1.08 |   0.65 | [−0.135, 0.043, 0.17] | [0.02, 0.018, −0.1]  |
| 雨幕遗庭 |  0.13 |   6580 |   0.04 | 0.96 |     0.32 |       1.14 |   0.55 | [−0.1, 0.01, 0.11]    | [0.08, 0.045, −0.1]  |

每种灯光各取 11 对相同回放时刻，读回含 UI 的原生画面。用 0.2126、0.7152 和 0.0722 加权 8 位 sRGB 通道并四舍五入，再计算值不超过 1 的像素占比。晨光场景中该占比均值从 0.645% 降至 0.253%，落日场景从 1.087% 降至 0.497%。这个指标用于检查屏幕暗部，无法判断材质是否正确或估算场景辐射亮度。

## Agent 操作

`viewOperations` 在视图装入调色模块时提供这三项操作。单用后处理器时，可从 `@crystal/post/agent` 导入 `filmOperations`，调用 `filmOperations(grade, "camera.grade")` 注册同一组操作。无需同时注册两次。

| 操作                 | 权限  | 行为                                                                      |
| -------------------- | ----- | ------------------------------------------------------------------------- |
| `camera.grade.stats` | read  | 返回当前调色参数。                                                        |
| `camera.grade.set`   | write | 更新一组参数，例如 `{ "shadows": [-0.1, 0.02, 0.1] }`。未知字段会被拒绝。 |
| `camera.grade.reset` | write | 恢复相机创建时的配置。                                                    |

## 计算顺序和成本

1. 在重建、测光和辉光合成之后，对线性 RGB 应用逐帧色温及白平衡。按 [SMPTE RP 2093 的日光色度公式](https://pub.smpte.org/latest/rp2093/rp2093-2020.pdf#page=12)求白点，再用 [XYZ 转线性 sRGB 矩阵](https://www.w3.org/TR/css-color-4/#color-conversion-code)计算相对 6500 K 的通道增益。这是日光白平衡近似，不模拟完整光谱。
2. 以曝光后的线性亮度平滑划分阴影和高光区域。低于 0.18 的部分逐渐应用阴影色，高于 0.18 的部分逐渐应用高光色。两者都在色调映射之前完成，处理顺序参考 [Epic 的场景线性调色说明](https://dev.epicgames.com/documentation/unreal-engine/color-grading-and-the-filmic-tonemapper-in-unreal-engine?lang=en-US)。
3. 用最亮通道相对 0.18 的曝光档数计算整像素共用的 S 曲线，逐帧 `contrast` 缩放该档数。`toe` 和 `shoulder` 控制曲线两端的斜率。保留材质比例的设计参考 [Khronos PBR Neutral 的目标](https://github.com/KhronosGroup/ToneMapping/blob/main/PBR_Neutral/README.md)。Crystal 使用独立曲线。峰值超过 0.4 后次亮通道逐步靠近峰值，线性亮度超过 1 后高光再渐进趋白，极亮像素的色相会随之变化。
4. 按需加入颗粒，最后由普通 UNORM 着色器或 sRGB 附件编码。每个处理器的显示常量从 48 字节增至 112 字节，RAM 与 VRAM 各增加 64 字节。没有新增纹理、查找表、历史或全屏通道。调用 `view.destroy()` 或 `post.destroy()` 释放处理器资源。调色对象本身只持有参数和着色器源码。
