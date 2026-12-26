# 雨幕遗庭 · VEILWARD

雨中穿过前庭与双阙长桥，挑战沉睡在瀑布后的守时者。进入游戏后按 Enter，走向前庭触发第一场战斗。锁定后可以绕着对手移动，留意盾牌的闪光和地面预警。击败前庭四名守卫与桥上的飞翼才能进入内殿。

[![雨幕里的时轮与红披风剑士](../previews/veilward-cover.webp)](http://127.0.0.1:4173/veilward/)

## 操作

| 动作                               | 按键                                       |
| ---------------------------------- | ------------------------------------------ |
| 移动、转动视角                     | WASD 或方向键、拖动鼠标                    |
| 三段连击                           | 按住 J 或鼠标左键                          |
| 格挡、弹反                         | K 或鼠标右键，迎击前约 0.23 秒按下可以反击 |
| 锁定目标                           | Q 或鼠标中键                               |
| 翻滚、跳跃                         | Shift、空格                                |
| 满能量爆发、治疗                   | E、F                                       |
| 暂停、从检查点重试、显隐界面、声音 | Esc、R、H、V                               |

支持手柄和触屏。守时者展翼之后会锁定落雷位置，看到紫色标记及时离开。结算显示用时、击败数、最长连击与倒地次数。画廊的[通关回放](../replays/veilward.json)使用同一套输入和固定步进。

| 前庭                                     | 双阙                                          | 守时者                                        |
| ---------------------------------------- | --------------------------------------------- | --------------------------------------------- |
| ![近战与预警](../previews/veilward.webp) | ![桥上飞翼](../previews/veilward-bridge.webp) | ![守时者降临](../previews/veilward-boss.webp) |

| 落雷                                     | 结算                                     |
| ---------------------------------------- | ---------------------------------------- |
| ![落雷](../previews/veilward-storm.webp) | ![结算](../previews/veilward-clear.webp) |

## 调试和二次开发

苔岩默认用六棵[虚拟几何层级](../../docs/virtual-geometry.md#两款游戏的实测)选择相机和光源的可见簇。调用 `stage.geometry.stats` 查看驻留与下载，`stage.geometry.set` 的 `display` 可设为 `pages` 或 `shaded`。启动时使用 `?geometry=classic` 对比原有远近两档岩石，或用 `?geometry=full` 检查全精度模型。

执行 `pnpm dev` 后打开[原生分辨率](http://127.0.0.1:4173/veilward/)或[质量优先的时域重建](http://127.0.0.1:4173/veilward/?resolution=quality)。加上 `motion=off` 可关闭运动模糊。画面使用反向深度，界面在场景后处理完成后由 WebGPU 绘制。

用 `node --conditions=crystal scripts/agent.mjs veilward --write --debug` 启动暂停的浏览器。搜索 `ward.`，调用 `ward.input` 时传入 `{"action":{"type":"start"}}`，再通过 `game.step` 推进模拟。读取 `ward.state` 和 `ward.foe` 查看双方位置、动作进度与资源，`ward.threats` 返回预警和弹丸，`ward.stats` 查看场景几何、特效与灯光。其余接口可按 `ability.`、`stage.`、`gpu.` 和 `resources.` 发现。

[战斗](combat/README.md)在同一个 ECS 世界内处理输入、技能、生效窗口和伤害。角色姿态在绘制时插值，[特效](fx/README.md)和音频订阅战斗事件。录像只保存输入，重放不依赖视频文件。

## 背光庭院的石缝

![同机位对比地砖环境遮蔽，左边是原始素材，右边按高度重建](../../docs/images/veilward-floor.webp)

前殿与终殿使用相同机位和时域采样顺序，只替换地面数据纹理。在前殿画面右侧 530×440 的背光区域，8 位 RGB 均值由 35.80 恢复到 73.24。原素材的红通道全为零，现用[同组高度图烘焙石缝遮蔽](../scenery/README.md)，保留原光源与水面反射。
