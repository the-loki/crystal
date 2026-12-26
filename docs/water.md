# 定向水波

`@crystal/water` 导出 `waterWGSL`。把这段 WGSL 和[渲染器](renderer.md)的世界坐标噪声一起传给自定义材质。它不创建纹理、采样器、绑定组或额外的渲染通道。项目可继续把第 3 组留给地形虚拟纹理。

```ts
import { worldNoiseWGSL } from "@crystal/renderer";
import { waterWGSL } from "@crystal/water";

const surfaceWGSL = () => ({
  functions: worldNoiseWGSL + waterWGSL,
  body: `
    let wave=waterWaves(f.world.xz,worldDx.xz,worldDy.xz,time,vec2f(.4,.3));
    s.normal=unit(vec3f(-wave.x,1.,-wave.y));
    s.roughness=wave.w;
  `,
});
```

`waterWaves(position, dx, dy, time, wind)` 在水平面上求值。位置和两个屏幕方向的相邻像素位移都用米表示，`time` 使用模拟秒数。`wind` 的方向是波浪前进的方向，向量长度是归一化强度，范围 0 到 1。零风时仍有弱涌浪。使用固定方向、世界坐标和同一时钟，暂停、回放和多视图可得到相同的波形。

返回的 `vec4f` 中，`xy` 是沿世界 X 和 Z 的高度梯度，`z` 是相对静水面的高度，单位米，`w` 是 GGX 感知粗糙度。示例保留平面网格，仅改变着色。波高还可用于调整水下光程。地平线附近如将两条像素位移合成单个标量，会让顺着视线延伸的长波过早消失。

两组重力波分别沿主风向和斜交方向传播，按[深水波色散关系](https://uhslc.soest.hawaii.edu/ocn620/notes/surface-waves-1.html)计算相速度。波峰用二次谐波收窄，法线由同一高度函数求导。缓慢变化的风区调制幅度和相位，法线省略风区自身的导数。局部流动叠加三组更短的风纹。这些细节只影响斜率和高光宽度，随像素尺寸逐渐减弱。根据两个屏幕方向上的相位变化衰减细小波纹，把未分辨的斜率方差计入高光宽度。这种尺度分离参考[实时海洋光照研究](https://onlinelibrary.wiley.com/doi/full/10.1111/j.1467-8659.2009.01618.x)，这里采用固定数量波列的解析近似。

## 浅滩与浪花

需要破浪时，在同一材质内调用 `waterBreakers(position, dx, dy, time, wind, depth, gradient, wave)`。前五项与 `waterWaves` 保持一致。`depth` 是相对静水面的有符号深度，单位米，水下为正。`gradient` 是深度沿世界 X 和 Z 的梯度，指向较深的一侧。`wave` 传入前面计算的波列结果。返回值的 `xy` 和 `z` 分别加到原有的高度梯度与波高上，`w` 是 0 到 1 的泡沫覆盖率，可用来混合浅色和提高粗糙度。

```wgsl
let surf=waterBreakers(f.world.xz,worldDx.xz,worldDy.xz,time,wind,depth,gradient,wave);
s.normal=unit(vec3f(-wave.x-surf.x,1.,-wave.y-surf.y));
s.roughness=wave.w+.27*surf.w;
s.albedo=mix(s.albedo,vec3f(.87,.96,.915),surf.w);
```

按[浅水波速](https://uhslc.soest.hawaii.edu/ocn620/notes/surface-waves-1.html)在 3.8% 的参考坡面上估计相位，再按局部坡度做有界修正。水底陡变时，同一波峰不会在相邻像素间折返数次。风和岸坡决定浪花的范围。用 [0.78 的破波高度与水深比](https://coastalwiki.org/wiki/Breaker_index)作为起点，按[岸坡陡缓](https://coastalwiki.org/wiki/Surf_similarity_parameter)收窄陡岸的白沫。远处将像素内分不清的浪头过渡到平均覆盖率。深水区只在强风吹起的陡峭波峰背风侧生成白沫。该近似不求解水量、潮位和泥沙输运。

运行 `pnpm test:gpu` 检查传播方向、各向异性过滤、波高与法线的一致性、岸坡响应、白沫范围和固定时刻的可重复性。

## 地面积水的涟漪

只需要雨滴时，可以单独导入 `@crystal/water` 的 `rainRipplesWGSL`，放在 `worldNoiseWGSL` 后面。它在两个不同方向、尺度和周期的格子中生成扩张的环形脉冲。每个脉冲在到达格子边界之前衰减。同一坐标和时刻的斜率固定，暂停和回放无需缓存粒子。

```wgsl
let pixel=max(length(worldDx.xz),length(worldDy.xz));
let slope=rainRipples(f.world.xz,time,pixel);
s.normal=unit(s.normal+vec3f(-slope.x,0.,-slope.y)*frame.surfaceParams.x);
```

位置和单像素在地面的跨度用米，时间用秒。远处的细圈先衰减，跨度达到 4.2 厘米时跳过计算。示例把雨量放在 `surfaceParams.x` 里，再按积水深浅控制水膜反光、涂层和粗糙度。它独立采样[近景降雨](effects.md#跟随视点的三维雨场)的强度，环纹与空中的雨线没有逐滴配对。
