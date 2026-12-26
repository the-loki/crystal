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

运行 `pnpm test:gpu` 检查传播方向、各向异性过滤、波高与法线的一致性和固定时刻的可重复性。
