# 从参与介质、空间体积到镜头输出，哪些现代场景能力值得优先接入

[研究问题与约束](https://github.com/the-loki/crystal/issues/7) · 2026-12-26 · 对照 [Crystal 基线](https://github.com/the-loki/crystal/tree/023eacb4722afcf3858684d33beea4386d29c328)。以下为实现建议及可复核的载荷估算，均未在这次调研中作为新功能实测。基线后的并行开发不在现状清单内。

**建议先让一套环境参数贯穿场景、镜面和镜头。** 第一批投入相机区域混合、可采样的场景深度、指数高度雾与少量局部雾、HDR 测光、基础环境贴图和材质数据。雾束确实需要被屋檐截断或染上灯色时，再开视锥体积光。近景优先法线与间接光，湖面优先沿用平面镜像。每项应能说明消耗哪张图、替代哪段旧计算、关掉能省多少。

## 基线上已经有什么

| 路径 | 已核对的实现 | 下一步和容易重复的部分 |
| --- | --- | --- |
| 大气 | [前向材质和天空](../../packages/renderer/src/shaders.ts)对物体用 `1−exp(−(距离×密度)²)` 混色，天空由方向渐变、日盘与光晕生成。[千灯山](../../examples/momiji/atmosphere.ts)另有云、月夜与水面代码。 | 保留廉价路径。接管雾时关闭原距离雾。背景天空、表面环境反光和雾色需要共同光源。当前天空自定义函数没有同步改变镜面环境采样。 |
| 光影 | [瓦片灯](../../packages/lights/src/shaders.ts)支持点光与聚光，[虚拟阴影](../shadows.md)只处理一盏定向光。[光照贴图](../lightmap.md)给指定平面烘焙一次漫反射间接光。 | 补环境照明与动态对象的空间探针。点灯照亮雾、点灯投影和几何投向雾的阴影需分别计费、分别验收。灯光瓦片没有三维深度切片。 |
| 材质与水 | [glTF 入口](../../packages/gltf/src/primitive.ts)接受不透明材质、底色图及金属度和粗糙度系数。[千灯山渲染图](../../examples/momiji/scene.ts)用另一台相机绘制镜像，经湖面材质与虚拟纹理采样。 | 补切线、法线、发光、数据纹理和遮罩。先改进已有镜像的粗糙度、岸线、水下厚度。水面反光无法提供水下折射用的不透明场景颜色。 |
| 深度与历史 | [附件实现](../../packages/renderer/src/targets.ts)仅在运动路径保存并公开单采样深度。普通路径结束时丢弃深度。[遮挡剔除](../renderer.md#分层深度遮挡剔除)用指定遮挡物的最远深度保守测试包围体。[TAA](../taa.md)在相同尺寸上处理颜色、深度和速度。 | 深度输出应可单独开启。遮挡物金字塔缺少其他物体和最近表面，不能代替场景深度。低分辨率时域重建需要独立输出尺寸和采样映射。 |
| 镜头 | [后处理](../post.md)已有 HDR、四级辉光、空间放大、边缘抗锯齿、清晰化、曝光乘数、温度、对比、饱和度与暗角。[辉光图](../../packages/post/src/graph.ts)关闭后不分配中间纹理。 | 复用现有亮部提取和降采样。缺少场景自动测光、区域参数、物理景深和独立运动模糊。内部浮点 HDR 与屏幕 HDR 输出要分开声明。 |

## 空间体积先分清谁在采样

**相机所在区域**控制一次视图的参数。UE 的[后处理体积](https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-effects-in-unreal-engine)有全局覆盖、优先级、边界混合和权重，同优先级的重叠顺序没有保证。Unity [按优先级排序](https://github.com/Unity-Technologies/Graphics/blob/09e812d2cbd497aa507fe67c07319cd9e384388c/Packages/com.unity.render-pipelines.core/Runtime/Volume/VolumeCollection.cs#L78-L96)，[按相机到碰撞体的距离与权重混合](https://github.com/Unity-Technologies/Graphics/blob/09e812d2cbd497aa507fe67c07319cd9e384388c/Packages/com.unity.render-pipelines.core/Runtime/Volume/VolumeManager.cs#L810-L882)，并[逐组件应用覆盖](https://github.com/Unity-Technologies/Graphics/blob/09e812d2cbd497aa507fe67c07319cd9e384388c/Packages/com.unity.render-pipelines.core/Runtime/Volume/VolumeManager.cs#L635-L661)。

建议沿用 [ECS 状态和帧生命周期](../engine.md)。区域实体只存球、盒、世界变换、作用层、优先级、边界宽度、权重与显式覆盖字段。每视图从场景默认值起算，按优先级升序、稳定实体标识次序依次混合。世界距离 `d` 取相机到体积外边界的非负距离，内部取 0。可用 `weight × (1−smoothstep(0, width, d))` 作为连续项权重，零宽度走包含测试。颜色在线性空间混合，曝光补偿按 EV 混合，离散资源选择设明确阈值和滞回。未覆盖的字段保持原值。镜面相机通常沿用主相机的镜头设置，几何视锥和介质路径由镜面自己决定。测试包括重叠、同优先级、零厚度、重放和两台相机进出不同区域。

**穿过视线的介质**可在相机外出现。按每条光线及其穿过的长度求贡献。**空间光照探针**由着色点或体积采样点选取。三者可共用 [空间查询](../spatial.md)和变换快照，各自的采样位置和混合规则应保持独立。相机站在雾团外也要看见雾，相机在室外时室内物体仍应采室内探针。

## 大气、局部雾和光束

1. **山间低雾用高度积分。** [UE 指数高度雾](https://dev.epicgames.com/documentation/en-us/unreal-engine/exponential-height-fog-in-unreal-engine)提供两组高度层、起点、截止和方向入射色。按 [PBRT 的透射率定义](https://www.pbr-book.org/4ed/Volume_Scattering/Transmittance)可为 Crystal 推导闭式解。设世界单位为米，单位视线在 Y 轴上的分量为 `dy`，有效线段起点高度为 `y`、长度为 `D`。若消光系数 `σ(y)=σ₀ exp(−k(y−y₀))`，令 `u=k dy D`，则光学厚度 `τ=σ(y) D (1−exp(−u))/u`，透射率 `T=exp(−τ)`。接近水平时用 `1−u/2+u²/6` 避免消减，限制极端指数并保证 `0≤T≤1`。沿程源色恒定时取 `C=T C背景+(1−T) C雾`。先用双精度数值积分核对仰视、俯视、水平和相机在层内的结果。若场景单位不同，明确换算密度和长度。
2. **少量雾团用解析交段。** [UE 局部雾](https://dev.epicgames.com/documentation/en-us/unreal-engine/local-fog-volumes-in-unreal-engine)在球形内叠加高度与径向变化，基础模式按距离和优先级合成。在体积模式覆盖的近景，局部介质参与体素化。建议给球或有向盒求进出点，把区间裁到相机、场景表面和有效雾距。均匀密度可直接积分，噪声和径向衰减用有上限的分段采样。按屏幕瓦片过滤候选体，记录最大重叠和溢出。仅在不相交时近远顺序合成才精确。异色重叠时在共同区间内相加消光和散射系数，或明确将排序标成近似。零厚度、逆光剪影和隔墙遮挡分别出基准图。
3. **需要阴影与局部照明时改用视锥网格。** [UE 体积雾](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-fog-in-unreal-engine)受网格覆盖距离、灯光以及时域滤波影响。[Unity HDRP 的体积纹理](https://github.com/Unity-Technologies/Graphics/blob/09e812d2cbd497aa507fe67c07319cd9e384388c/Packages/com.unity.render-pipelines.high-definition/Runtime/Lighting/VolumetricLighting/VolumetricLighting.compute#L78-L81)、[沿视线的对数切片](https://github.com/Unity-Technologies/Graphics/blob/09e812d2cbd497aa507fe67c07319cd9e384388c/Packages/com.unity.render-pipelines.high-definition/Runtime/Lighting/VolumetricLighting/VolumetricLighting.compute#L551-L601)和[辐亮度累计](https://github.com/Unity-Technologies/Graphics/blob/09e812d2cbd497aa507fe67c07319cd9e384388c/Packages/com.unity.render-pipelines.high-definition/Runtime/Lighting/VolumetricLighting/VolumetricLighting.compute#L749-L779)展示了可核对的实现。建议先以低分辨率计算每格消光、散射和发光，复用 Forward+ 候选灯并再次检查灯在该深度的范围。沿视线从近到远积累 `L ← L + T L段`、`T ← T T段`。首次只采定向光阴影，将其他灯的体积贡献设为可选。无阴影的灯可能穿墙。先用单独的低分辨率定向遮挡或虚拟阴影的常驻根页，避免雾沿整条光线请求细页并挤掉表面阴影。启用体积网格后，在其覆盖区间停用同一层的解析雾，远处才续接剩余路径。
4. **体积历史单独判断。** [Godot](https://docs.godotengine.org/en/stable/tutorials/3d/volumetric_fog.html)把体积雾限制在 Forward+，并指出时间滤波强度与拖影的取舍。建议第一版先测无历史和低切片数，再按三维采样点重投影，切镜、投影范围或介质突变时拒绝历史。只用表面速度无法代表空气的运动。闪光、火星和探照灯要允许关闭体积散射或减少历史权重。高质量验收看瞬时光源消失后几帧的亮度曲线。
5. **天空和云分两次投入。** [UE 天空大气](https://dev.epicgames.com/documentation/en-us/unreal-engine/sky-atmosphere-component-in-unreal-engine)分开保存透射、多次散射、当前视角天空和空气透视。建议先让太阳方向、天空辐亮度、阴影和环境照明共用同一太阳参数。需要连续日夜或高度变化时再预算查找表。介质参数变化重建基础表，视点高度和太阳变化更新视角表，单纯曝光变化留在显示路径。空气透视与全局雾需指定各自介质和作用区间，防止地平线发白。[UE 体积云](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-cloud-component-in-unreal-engine)区分二次步进与云影贴图。千灯山可先用二维云层和随风移动的透光图，优先验证云影与日光方向、地面和雾的一致性。飞行、穿云或明显的云层视差才值得另开低分辨率三维步进。

## 照明、探针和材质

**先有可验证的环境光。** [Filament 的间接光照实现说明](https://google.github.io/filament/main/filament.html)给出用球谐函数近似漫反射、预过滤环境贴图与分离积分近似镜面反射的做法。[UE 天光](https://dev.epicgames.com/documentation/en-us/unreal-engine/sky-lights-in-unreal-engine)能捕获天空环境，[局部反射捕获](https://dev.epicgames.com/documentation/en-us/unreal-engine/reflections-captures-in-unreal-engine)补充局部空间信息。建议从离线处理一张线性 HDR 环境图开始。低阶 RGB 球谐系数给漫反射，粗糙度选择预过滤立方图的 mip，公共二维积分表补偿视角和粗糙度。环境光替代当前解析半球的同一部分。明确烘焙贴图是否已包含天空，避免反复相加。太阳圆盘过亮时应分离显式日光。验证白炉、灰球、镜面球、环境旋转与粗糙度梯度。

| 条件 | 建议 | 风险与对照 |
| --- | --- | --- |
| 夜间灯笼密集、近处墙体漏光 | 先以[瓦片光源](../lights.md)统计超额数。给少量关键聚光灯安排有预算的深度图。需要灯具光形才加 [IES 配光](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-ies-light-profiles-in-unreal-engine)。 | 配光只改变角向强度。遮挡需要真实深度。点光全向投影若用立方图要算六面和更新次数。曝光固定时测挡墙开合与亮度衰减。 |
| 室内外漫反射变化、可动角色 | 从静态网格探针起步，按三线性权重查球谐系数，墙两侧加可见性或区域约束。静态接收面继续用光照贴图。[UE 体积光照贴图](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-lightmaps-in-unreal-engine)在几何附近加密，并通过砖块预算控制内存。 | 检查贴墙移动、越界回退和关灯后烘焙失效标记。统一记录探针是直接、间接还是两者合计。未烘焙的区域回退到全局环境。 |
| 金属、室内局部镜面 | 使用球或盒范围的局部反射探针，近墙采用盒投影校正。可以沿用 [UE 前向渲染](https://dev.epicgames.com/documentation/en-us/unreal-engine/forward-shading-renderer-in-unreal-engine)按视锥网格选取灯光和捕获的思路，限制每格候选。 | 静态捕获看不到动态物体。实时捕获有六面渲染和预过滤成本。分帧更新时只交换完成的整套结果，避免旋转镜头时面间接缝。 |
| 近景接触、动态间接光 | 先用完整深度与法线做半分辨率环境遮蔽，按深度和法线双边上采样，作用于环境项。只有画外替代数据和时域验证到位再评估屏幕空间间接光。 | [UE Lumen](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine)在屏幕跟踪后还有独立追踪回退，且列出与前向渲染的兼容限制。单张屏幕深度看不到画外和遮挡后的几何。直接把最终图压暗还会误伤自发光和直射光。 |

**材质链应从数据正确性开始。** [glTF 的切线约定](https://github.com/KhronosGroup/glTF/blob/748284ce8a88a147e7369ac404963d561a80b44f/specification/2.0/Specification.adoc#L1650-L1720)给出切线手性，[颜色与材质数据](https://github.com/KhronosGroup/glTF/blob/748284ce8a88a147e7369ac404963d561a80b44f/specification/2.0/Specification.adoc#L2709-L2795)区分 sRGB 底色和发光图、线性粗糙度 G 与金属度 B，[遮蔽与遮罩](https://github.com/KhronosGroup/glTF/blob/748284ce8a88a147e7369ac404963d561a80b44f/specification/2.0/Specification.adoc#L2887-L2945)还涉及遮蔽 R 和透明度阈值。建议增加可选切线流，以镜像 UV、负缩放、非均匀缩放和缺切线的网格验证。遮罩轮廓要一致参与主视图、深度和阴影，暂时不能求相同轮廓的遮挡物必须退出保守剔除。湿漆与湿瓦可加一层[清漆材质](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_clearcoat)，检验高光增加时底层反射的衰减。当有资产明确需要多层材质时，再参考 [UE Substrate](https://dev.epicgames.com/documentation/en-us/unreal-engine/substrate-materials-in-unreal-engine)的材质组合方式，同时测量着色复杂度与内存消耗。

## 湖面与透明物体

- **水面相对平整、岸景要求稳定**时继续用[平面镜像](https://dev.epicgames.com/documentation/en-us/unreal-engine/planar-reflections-in-unreal-engine)。保留画外岸景的代价是第二次视图剔除和着色。降低分辨率、裁去水下几何、按可见湖面范围启用、控制粗糙度模糊。镜像中禁用对湖面自身的捕获。镜面已经带雾时，明确水面到岸景、水面到主相机两段的归属，镜面相机的虚拟水下路径不能再次加雾。
- **需要岸浅水深和折射**时，参考 [UE 单层水](https://dev.epicgames.com/documentation/en-us/unreal-engine/single-layer-water-shading-model-in-unreal-engine)。先保存没有水的不透明颜色和深度，随后在独立通道按线性深度重建水面至背景的路径，用分通道透射和散射混合水底、菲涅耳反射和波纹法线。屏幕射线越界或折射采到前景时回退到未偏移颜色。厚度近似无法还原画面外的水下几何。水面前方透明粒子要用粒子自身深度做柔化和雾衰减。与镜头穿过水面的水下效果分别验证。
- **水洼和非平面反光**可共享[屏幕空间反射](https://dev.epicgames.com/documentation/en-us/unreal-engine/screen-space-reflections-in-unreal-engine)与完整深度层级，边缘、背面和离屏命中率不足时回退到局部探针或环境。屏幕反射、平面镜像、探针各自产生带置信度的候选结果，最终只分配一份镜面能量。对照移动小船出画、相机掠过岸边、前景栏杆挡水以及反射字幕是否被错误捕获。

## 从低分辨率到镜头输出

建议按 [图形路线](../graphics-roadmap.md)和[渲染图的资源版本](../graph.md)衔接下面的顺序。未启用的通道直接跳过。需要在前向材质内使用的环境遮蔽要提前做深度或法线预通道。只在后处理使用的深度可由不透明绘制保存，不应无条件再画一次。

1. 不透明物与遮罩 → 水面 → 大气与雾 → 透明和受环境影响的发光物。让前向着色或独立合成通道二选一地施加同一段雾。粒子若在不透明之后单独绘制，按自身距离取透射率，否则一团近景火花也会被远山雾抹掉。
2. 以单采样的低分辨率线性 HDR、深度、未抖动的当前到前帧速度和投影抖动做**一次**时域处理。原尺寸选 [TAA](../taa.md)，降低场景尺寸时选时域超分或 [Catmull–Rom 空间放大](../post.md)。[UE 的时域重建](https://dev.epicgames.com/documentation/en-us/unreal-engine/temporal-super-resolution-in-unreal-engine)强调历史拒绝、遮挡和细节稳定，[AMD 的反应遮罩说明](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-temporal/)解释了透明与缺速度区域的问题。Crystal 应把低分辨率运动按两轴比例映射到输出网格，对水波、火花与无可靠速度的发光变化降低历史权重。相机切换和历史尺寸变化要区分，逐视图记录。不要把时域超分和同尺寸 TAA 串联。对照固定输出尺寸、同一内部尺寸、相同曝光的纯空间重建，再测真实全尺寸参考。这里没有接入 UE 或厂商运行库。
3. [景深](https://dev.epicgames.com/documentation/en-us/unreal-engine/cinematic-depth-of-field-in-unreal-engine)需要焦距、光圈、焦平面及有符号弥散圈，先分离前景和背景再合成。[运动模糊](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-motion-blur)需要考虑快门、跨帧时间和遮挡边缘，暂停时禁用。两者可先作为摄影模式选项。若在重建后运行，低分辨率深度和速度要按前景优先的规则映射到输出网格。分别拍摄前景细枝、焦平面文字、横向穿行亮点。[UE 镜头效果](https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-effects-in-unreal-engine)可用于校对参数语义。
4. **测光读取未加辉光、未绘制 UI 的 HDR。** [UE 自动曝光](https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-exposure-in-unreal-engine)提供对数亮度直方图和明暗适应。建议先用定曝光作回归基准，再做 GPU 直方图、分位裁剪、亮暗各自的适应速率和上下限。设存储值为 `C=P L`，先除以本帧预曝光 `P` 再测光。若目标曝光为 `E`，显示端只乘 `E/P`，前帧历史乘 `P当前/P前帧`。世界亮度阈值也要随 `P` 变化。保持现有预曝光阈值模式兼容。曝光随模拟时间推进，暂停预览、跳步、切镜与黑帧要有定义。局部曝光再单独评估边缘光晕和时间闪烁。
5. **辉光、眩光与色彩。** 沿用现有[辉光着色器](../../packages/post/src/shaders.ts)的软阈值和多尺度降采样，先增加各级权重、色染和分辨率一致的半径。只有需要真实镜头点扩散形状再考虑 [UE 卷积辉光](https://dev.epicgames.com/documentation/en-us/unreal-engine/bloom-in-unreal-engine)一类高成本路径。眩光和镜头污渍可复用亮部，验证遮挡和镜头朝向，避免月亮和 UI 同时触发。先线性合成，调色和[显示映射](https://dev.epicgames.com/documentation/en-us/unreal-engine/color-grading-and-the-filmic-tonemapper-in-unreal-engine)只做一次。使用色卡、线性灰阶、高亮渐变和像素级 UI 对照，排查二次 sRGB 编码。原生分辨率 UI 放最后。

## 资源账与质量档

[WebGPU 核心限制](https://www.w3.org/TR/webgpu/#limits)的默认绑定组数是 4，每个着色阶段默认最多 16 个采样纹理。按设备实际限制和已启用特性检查。当前[渲染器](../renderer.md#材质扩展)已将组 0、1、2、3 分给场景、阴影、贴图、材质扩展。优先整合现有布局、使用纹理数组或拆出独立通道，不能假定还有第五组。遵守 [WebGPU 用途兼容性](https://www.w3.org/TR/webgpu/#compatible-usage-list)，禁止同一通道把相同子资源同时当作采样源和可写附件。MSAA 的颜色解析不会自动提供可采样的单样本深度。选择逐样本深度读取或另建单采样路径时，必须用细边和天空交界验证。

以下以 1920×1080、1 MiB = 1,048,576 字节为例，根据[纹理格式](https://www.w3.org/TR/webgpu/#texture-format-caps)与[项目计费规则](../resources.md)计算理论载荷，未含驱动对齐、浏览器副本、读回、临时过渡和旧资源在途成本。已有附件只计新增部分。

| 资源 | 计算 | MiB |
| --- | --- | ---: |
| 一张全尺寸线性 HDR | `1920×1080×8` | 15.82 |
| 一张 32 位深度，或双通道半精度速度 | `1920×1080×4` | 7.91 |
| 同尺寸双缓冲颜色与深度历史 | `1920×1080×(8+4)×2` | 47.46 |
| 当前四级辉光 | 每级宽高向上取整，除数 2、4、8、16，每像素 8 字节 | 5.25 |
| 一张半宽半高镜像或临时 HDR | `960×540×8`，另算深度 | 3.96 |
| 单张体积网格，每格 RGBA16F | `120×68×32×8` 与 `240×135×64×8` | 1.99 或 15.82 |
| 一套预过滤环境立方图 | 每面起始 128²，完整 mip 链，共六面，RGBA16F | 1.00 |
| 均匀漫反射探针网格 | `32³×9` 个 RGB 半精度系数，假设紧密打包，另算可见性和对齐 | 1.69 |

**三张高档体积纹理约占 47.46 MiB**，与一套全尺寸双缓冲颜色和深度历史相当。若只需要不透明表面的雾，可沿每个低分辨率像素累积到表面，保留二维结果并按深度上采样。需要多层透明物按各自距离受雾时，三维积分结果才有额外价值。[图内瞬态别名](../graph.md#依赖裁剪和分配)只给描述一致且寿命不重叠的图像。外借纹理、未提交帧和跨帧历史必须分开管理。

| 档位 | 选择条件 | 预算或能力不足时 |
| --- | --- | --- |
| 基础 | 2D、轻量 3D 或没有可采样深度。保留直接显示、解析天空、距离或高度雾、固定曝光。 | 不导入三维体积、历史和探针插件。关闭可选项后检查图、包体和内存都能回落。 |
| 场景 | 室外第三人称或固定全景。局部雾、按需深度、环境照明、原有辉光和一张受控镜像。 | 降低镜像尺寸与更新频率，限制重叠体积和灯数。保留全局环境与解析高度雾。 |
| 体积和摄影 | 有明确逆光、移动光束、焦点变化或较高输出分辨率需求，并已有测量余量。 | 先调大体积网格像素跨度，再缩短有效距离、减少切片和参与的灯。关闭体积历史时复核闪烁。时域输入不完整时保留空间放大。 |

## 怎么判定值得默认开启

- 固定相机路径和随机种子，覆盖山寺日夜、门内外、湖面、雾中闪光、黑白阶跃及相机切换。对照禁用、单项、完整组合与高质量参考。静止看像素误差，运动看连续帧中亮边残留和波动。手机视口验证构图，移动 GPU 性能另测。
- 用 [GPU 追踪](../engine.md#按需测量-gpu-耗时)分开报告 CPU 编码、GPU 各通道、整帧中位数和高分位，以及缺失的时间戳。固定预热长度，交错启停，记录适配器、尺寸、采样数与历史帧数。采样帧内不执行截图或同步读回。用 [Agent](../agent.md)按需查活动区域、雾网格尺寸、候选灯和溢出、曝光、探针命中、历史失效原因、物理槽与峰值。写操作走输入队列，使回放可复验。
- 增加奇数尺寸、1 像素边界、设备能力不足、预算拒绝、连续缩放、中止提交、设备丢失与双重销毁。检查旧资源退账前的峰值和队列完成后的回落。若省下的场景绘制成本低于新增历史、重建与后处理成本，就继续让项目按需开启。
