# 三款游戏的实机画面对照

下图均取自 2560 × 1440 的 WebGPU 画布。序号从模拟起点算起，步长为 1/60 秒。执行 `pnpm dev` 后可从[示例集](http://127.0.0.1:4173/)选取游戏和回放。[回放输入](recording.md#实机回放)可用于复现操作。

## 日冕荒原

[全域巡览输入](../examples/heliograph/tour/reel.json) · [六站飞行输入](../examples/replays/heliograph.json) · [选择实时回放](http://127.0.0.1:4173/#heliograph)

### 南岸起飞与潮汐门

在[机坪](http://127.0.0.1:4173/heliograph/)按 Enter，用领航起飞，可以观察岸壁进入画面、湖面反光和机翼转向。以下两组对照使用相同机位、时段和预热帧数。左侧为 `a8ad093`，右侧为调整后。

| 调整前                                                            | 调整后                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------- |
| ![旧版南岸与湖盆](images/heliograph-launch-before.webp)           | ![爬升越过砂岩与浅滩](images/heliograph-departure.webp) |
| ![矿区两根管道在转角重叠](images/heliograph-pipework-before.webp) | ![分开的双管与支架](images/heliograph-pipework.webp)    |

| 越过南岸跑道                                                | 飞向潮汐门                                                  |
| ----------------------------------------------------------- | ----------------------------------------------------------- |
| ![航站、标线和发动机尾焰](images/heliograph-threshold.webp) | ![领航进入盐湖](images/heliograph-shore.webp)               |
| ![海蚀拱全貌](images/heliograph-tide-arch.webp)             | ![穿过信号楼与吊灯下方](images/heliograph-tide-lights.webp) |
| ![日间仪表与下视窗](images/heliograph-panel.webp)           | ![夜间仪表与湖面反光](images/heliograph-panel-night.webp)   |

### 共面闪烁复核

按每个分区一个采样姿态，分别展开 12 个分区与 HR-07 外机的不透明实例，排除只投影的批次。三角形总数由 4,437,476 变为 4,490,800。逐组检查朝向相同、顶点色不同的三角形对，要求法线点积至少 0.99999998，距平面不超过 1 毫米，重叠面积达到 0.00001 平方米且至少占较小三角形的 0.5%。候选从 15,146 对降至 0。计数包括被遮挡的面，范围限于所选姿态与同组几何。

[局部裁剪测试](../examples/heliograph/test/faces.ts)防止涂装重叠回归。另用 [512 × 512 材质测试](../examples/heliograph/test/bevel.ts)检查斜面在法线轻微变化时会不会切换纹理方向。两次绘制的红通道差超过 4 个灰阶的像素最多允许 16 个。运行以下命令可复查岩拱通道、机坪和沙丘站的材质。

```sh
node --conditions=crystal --test examples/heliograph/test/sandstone.test.ts examples/heliograph/test/faces.test.ts
node examples/heliograph/port/test/pad.browser.mjs
node examples/heliograph/erg/test/dial.browser.mjs
```

### 六站飞行与巡览

| 全域短片第 2,389 帧                                           | 六站飞行第 11,687 步                                                         |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| ![从货运线切到岩壁的第一帧](images/heliograph-reel-wall.webp) | ![驶向泄洪城闸口](images/heliograph-flight-lock.webp)                        |
| 六站飞行第 20,720 步                                          | 六站飞行第 21,300 步                                                         |
| ![观测环中央的日全食](images/heliograph-totality.webp)        | ![航程 82.18 公里，评级 A，得分 8,653](images/heliograph-flight-report.webp) |

### 核对岩壁切镜

第一次录制的第 2,389 至 2,391 帧能看到[没有岩壁的沙坡](images/heliograph-reel-empty.webp)。相机跨越分区时，碰撞几何仍在，绘制却要等分区加载。现在[切换后的第一帧](images/heliograph-reel-wall.webp)即按常驻碰撞数据提交岩壁。圆石和碎屑在预算允许时临时生成，内存紧张时连同对应投影一起撤下。

用相同输入重新录制。将两个原片各缩至 480 × 270，比较切换后前七帧的六次相邻变化。灰度绝对差超过 38 的像素占比峰值从 24.28% 降至 1.45%。这项检查针对该机位的短时跳变。日常测试另查[首帧提交与资源释放](../examples/heliograph/test/browser.mjs)。

### 桌面界面与实时回放

航图来自同一套有窗口的 Chromium 和 NVIDIA WebGPU。左图是修复前的图集上传问题，右图为修复后的同一页。下排为 2560 × 1440 的网页窗口，保留了播放器控件。点击[回放入口](http://127.0.0.1:4173/#heliograph)后选择「通关回放」，用标题旁的选择框切换输入。

| 旧图集与委托进度                                                    | 修复后的航图与全域短片                                               |
| ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| ![修复前，航图文字和图标缺失](images/heliograph-pad-empty.webp)     | ![修复后，F05 至 F08 及对应手柄按键](images/heliograph-pad-map.webp) |
| ![八项委托完成，已收集全部印章](images/heliograph-jobs-replay.webp) | ![全域短片中的盐湖极光](images/heliograph-aurora-replay.webp)        |

## 风切海岸

[在示例集中回放](http://127.0.0.1:4173/#saltline) · [游戏输入](../examples/replays/saltline.json)

| 第 1285 步，桥上加速至 230 km/h                                    | 第 1898 步，进入领跑位置                                    |
| ------------------------------------------------------------------ | ----------------------------------------------------------- |
| ![前车、拉索与海面](images/saltline-cables.webp)                   | ![海边拱廊下第六道门](images/saltline-portico.webp)         |
| ![第 2295 步，沿港口驶入最后一个赛段](images/saltline-marina.webp) | ![最终结果，36.189 秒，零罚时](images/saltline-result.webp) |

对照取自同一段[键盘记录](../examples/replays/saltline.json)。第 307 步比较起跑时的阳光、看台和海面。第 2855 步比较结算画面里的帆船与水色。发车计时和比赛成绩可以分别在图中核对。

| 原画面                                      | 迭代后                                                           |
| ------------------------------------------- | ---------------------------------------------------------------- |
| ![原起跑线](images/saltline-grid-old.webp)  | ![第十四轮，右侧看台上的观众等待起跑](images/saltline-grid.webp) |
| ![原赛后海湾](images/saltline-bay-old.webp) | ![第七轮，赛后海湾的帆船](images/saltline-bay.webp)              |

| 冲线前，第 2412 步                                 | 第十三轮看台检查机位                                     |
| -------------------------------------------------- | -------------------------------------------------------- |
| ![五车比赛的最后直线](images/saltline-sprint.webp) | ![迎光查看索膜、支柱和观众](images/saltline-stands.webp) |

看台特写使用独立机位，便于检查观众在倾斜台阶上的着座高度。沿途检查、驾驶和辅助设置见[风切海岸](../examples/saltline/README.md)。

## 雨幕遗庭

[在示例集中回放](http://127.0.0.1:4173/#veilward) · [游戏输入](../examples/replays/veilward.json)

| 第 416 步，贴近盾卫                                       | 第 883 步，踏上长桥                                                  |
| --------------------------------------------------------- | -------------------------------------------------------------------- |
| ![前庭近战火花和雨水反光](images/veilward-duel.webp)      | ![赶往桥头，两侧的灯笼倒映在湿木板上](images/veilward-lanterns.webp) |
| ![第 2251 步，守时者展开双翼](images/veilward-wings.webp) | ![S 级通关，十一记弹反，十五连击](images/veilward-result.webp)       |

沿[同一段输入](../examples/replays/veilward.json)重走从前庭到内殿的路线。第 70 步，检查披风是否穿过肩甲，背光处是否能分辨门环与头盔。

| 原画面                                       | 第十二轮                                                               |
| -------------------------------------------- | ---------------------------------------------------------------------- |
| ![原前庭门环](images/veilward-gate-old.webp) | ![光从时轮上方穿过，在两侧灯笼之间照亮披风](images/veilward-gate.webp) |

| 前庭至桥头                                                          | 桥头至内殿                                                          |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![第十三轮，第 536 步，贴身战斗的盾卫](images/veilward-guards.webp) | ![第十二轮，第 935 步，灯笼夹道的雨桥](images/veilward-bridge.webp) |
| ![第十二轮，第 1210 步，穿过内殿门廊](images/veilward-warden.webp)  | ![第十二轮，第 2665 步，守时者的落雷](images/veilward-thunder.webp) |

战斗靠近时可以看清盾徽，拉开距离后应能从地面识别落雷范围。操作、格挡时机和石缝材质的核对方法见[雨幕遗庭](../examples/veilward/README.md)。
