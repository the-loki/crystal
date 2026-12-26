# Crystal

Crystal 是以 WebGPU 和 ECS 为基础的 TypeScript 游戏引擎。玩家与智能体共享输入、游戏世界、固定模拟步和呈现结果。浏览器可直接连接操作目录，MCP 客户端只需要三个常驻工具。

- [引擎入口与生命周期](docs/engine.md)
- [玩法、事件和回放](docs/gameplay.md)
- [GPU 剔除、间接绘制、材质与阴影](docs/renderer.md)
- [程序化模型、矩阵与相机](docs/geometry.md)
- [虚拟几何分页](docs/streaming.md) 和 [一次反弹光照烘焙](docs/lightmap.md)
- [2D 与自渲染 UI](docs/2d.md) 和 [特效](docs/effects.md)
- [Jolt 与 Worker](docs/physics.md)
- [智能体操作与权限](docs/agent.md)
- [验收清单](docs/acceptance.md) 与 [Wayfinder 地图](https://github.com/the-loki/crystal/issues/1)

## 本地验证

使用 Node.js 24.14 以上和 pnpm 12.21。在仓库根目录执行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm bench
pnpm audit
```

`pnpm check` 依次检查 Biome、共享可空类型、TypeScript、Node 测试和各包的 ESM 与声明文件构建。工作区包通过 `workspace:*` 引用，开发条件为 `crystal`，普通导入使用构建后的 `dist`。当前没有发布 npm 包。

真实 GPU 检查需要本机 Chromium 和可用的 WebGPU 适配器。用 `CHROMIUM_PATH` 指定已有的 Chromium 可执行文件，或者运行 `pnpm exec playwright-core install chromium`。测试使用隔离的临时浏览器配置。

```sh
pnpm test:gpu
pnpm test:browser
```

后者包括 GPU 检查、普通 Worker 和启用跨源隔离的多线程 Jolt。浏览器应用需要安全上下文，可在本机使用 localhost。引擎不提供 WebGL 降级路径。
