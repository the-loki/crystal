# 刚体物理与 Worker

`@crystal/physics` 是可选模块。创建世界时才载入 [JoltPhysics.js 1.1.2](https://registry.npmjs.org/jolt-physics/1.1.2)。浏览器建议用专用 Worker，Node 测试可在当前线程创建独立世界。两者都使用固定时间步，坐标以米为单位，Y 轴向上。

## 一个落球场景

```ts
import { createPhysicsWorker } from "@crystal/physics";

const world = await createPhysicsWorker(new URL("./physics-worker.js", import.meta.url), {
  timeStep: 1 / 60,
  gravity: [0, -9.81, 0],
  bodies: [
    {
      id: 1,
      motion: "static",
      position: [0, -0.5, 0],
      shape: { type: "box", halfExtents: [8, 0.5, 8] },
    },
    {
      id: 2,
      motion: "dynamic",
      position: [0, 3, 0],
      mass: 1,
      shape: { type: "sphere", radius: 0.5 },
    },
  ],
  watchContacts: [[1, 2]],
});

try {
  const frame = await world.step(60, [{ type: "impulse", id: 2, impulse: [1, 0, 0] }]);
  const offset = 7 * frame.ids.indexOf(2);
  const center = frame.transforms.subarray(offset, offset + 3);
  const ground = await world.raycast([5, 2, 0], [0, -3, 0]);
  console.log(frame.tick, center, frame.contacts, ground, await world.inspect());
} finally {
  await world.dispose();
}
```

用 `await createPhysics(options)` 可在本地运行相同场景。省去 Worker URL，初始化后 `step`、`raycast`、`inspect`、`dispose` 同步返回。两种入口的[类型定义](../packages/gameplay/physics/src/types.ts)列出全部选项。

## 世界与命令

- `id` 是世界内唯一的无符号 32 位整数。`position` 为世界坐标，`rotation` 是单位四元数 `[x, y, z, w]`。球使用 `radius`，盒使用三轴半长 `halfExtents`，Y 轴胶囊使用 `radius` 和柱段半高 `halfHeight`。
- `static` 固定，`dynamic` 由求解器推进，`kinematic` 接受运动目标。`velocity` 的单位为米每秒，`angularVelocity` 为弧度每秒。可指定千克质量 `mass`、摩擦系数 `friction` 和恢复系数 `restitution`。省略质量时沿用 Jolt 根据形状计算的质量。
- `plane2D` 只允许 XY 平移和绕 Z 旋转，碰撞形状仍有厚度。`continuous` 为高速刚体启用线性扫掠。`sensor` 只检测接触。`watchContacts` 显式列出需观察的物体对，按每个固定步查询 Jolt 接触缓存，避免在求解器线程回调中修改世界。
- `step(count, commands)` 默认推进一步，每步默认 1/60 秒。步数限 0 到 600，`step(0)` 可取初始快照。命令整批校验通过后按数组顺序执行一次。回放保留初始场景、构建版本、线程模式、步数和每批命令。不同硬件或构建的逐位一致性没有保证。

| 命令       | 参数与行为                                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------- |
| `impulse`  | 给动态刚体施加 `impulse`，可用世界坐标 `point` 形成偏心冲量。                                                   |
| `velocity` | 设置非静态刚体的世界线速度 `velocity`，可同时设置世界角速度 `angularVelocity`（弧度每秒）。省略时保留当前自转。 |
| `move`     | 运动学刚体在本批正数步内移向 `position` 和可选的 `rotation`，批次结束时停止。                                   |
| `teleport` | 立即设置 `position` 和可选的 `rotation`，默认清零速度。                                                         |
| `drive`    | 设置车辆的油门、方向盘和制动，独立求解器保留最后输入。                                                          |
| `walk`     | 设置角色的世界 XZ 移动、朝向与单步起跳，独立求解器保留最后移动。                                                |

## 读取与释放

需要区分正碰和擦碰时，可在初始动态或运动学刚体上设置 `reportVelocity: true`。快照中的 `velocities` 只包含已开启的刚体。每项为 `{id, velocity, angularVelocity}`，单位为世界米每秒和弧度每秒。在 ECS 的 `late` 阶段用 `world.require(id, bodyVelocity)` 读取。连续碰撞可能截断本步位移，碰撞后剩余的切向速度应以求解器结果为准。每个开启报告的刚体额外估算 192 字节快照预算。

每份快照含模拟步序号 `tick`、`Uint32Array` 类型的 `ids` 和 `Float32Array` 类型的 `transforms`。先按 `bodies` 顺序列出初始刚体，再按 `characters` 顺序列出角色。每个 ID 对应位置三项与四元数四项。Worker 直接转移两块独立缓冲区，调用方可保留或继续转移。`contacts` 仅包含本批次观察到的接触变化，按模拟步序号和 ID 排序，每项为 `{tick, a, b, type}`，类型为 `begin` 或 `end`。睡眠可能导致接触缓存移除，不能仅凭 `end` 判断几何分离。

`raycast(origin, direction)` 查询从 `origin` 到 `origin + direction` 的线段，返回最近命中的 `id`、`fraction`、`position` 与 `normal`，未命中返回 `null`。`inspect()` 返回模拟步序号、固定步长、刚体数量、活动数量、配置的作业线程上限及 WASM 线性内存统计。

一个 Worker 同时处理一个请求，等待上一批完成后再发送下一批。使用最近已完成的快照渲染。初始化与后续请求均受 `timeoutMs` 限制，默认 10 秒。超时或线程错误会终止 Worker，需要重新创建。参数错误仅拒绝当次请求。`dispose()` 可重复调用，空闲时释放 Jolt 资源后退出，有在途请求时立即终止并拒绝该请求。

## RAM 预算和取消

在 `createPhysics` 或 `createPhysicsWorker` 选项中传 `memory: engine.resources`，即可与其他模块共享 [RAM 预算](resources.md)。也可以直接传入独立的 `Memory`。预算对象和可选的 `signal: controller.signal` 只保留在调用端。弹珠台已在[创建 Worker 时接入](../examples/pinball/main.ts)。

引擎在导入 Jolt 或创建 Worker 前一次预留线性堆与 JS 估算值。额度不足会抛出 `BudgetError`，也会保留无法帮助本次分配的空闲缓存。每个求解器有独立预留。调用 `inspect()` 查看以下字节数。

| 字段                 | 含义                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `initialMemoryBytes` | 支持的 Jolt 1.1.2 构建在启动前按 128 MiB 计费，单线程和多线程各有一块堆，多线程的作业线程共享同一块。                                                  |
| `memoryBytes`        | 实测的 WASM 线性内存视图长度。模块加载时核对容量，当前只支持同样大小的固定堆构建。                                                                     |
| `freeBytes`          | Jolt 通过 `sGetFreeMemory()` 报告的堆内可用量。它已包含在预留的线性内存里，不能抵扣应用 RAM 用量。                                                     |
| `estimatedJsBytes`   | 每个运行环境估算 8 MiB，另加每个刚体 512 字节、每对监测接触 128 字节、每个角色或车辆控制器 4096 字节。多线程版计入主求解器和上游预建的 16 个线程环境。 |
| `snapshotBytes`      | 每个初始刚体的 ID 与变换共 32 字节，另计每车约 1024 字节、每角色约 256 字节的在途遥测。                                                                |

`resources.list` 中常驻预留的标签为 `Jolt WASM heap + JS estimate`。每次推进前另申请 `Jolt snapshot`，失败时模拟时钟不会前进。快照从 Worker 转移后归调用方所有，返回或报错时在途预算即归还。保留多帧快照时由宿主另行登记。接触事件、命令副本、编译缓存及浏览器线程开销随宿主变化，JS 估算仅供规划，不能据此推算进程物理驻留量。

可用 `AbortController.abort()` 中止启动或结束整个求解器。Worker 会终止，未完成请求会被拒绝。当前线程的模块导入和 WASM 初始化无法强制中断，完成当前异步阶段后再清理。初始化失败、超时、线程错误和 `dispose()` 都会归还常驻预算。实际内存回收时机仍取决于运行环境。

## 打包与部署

把 `@crystal/physics/worker` 作为独立 ESM 入口输出为 `physics-worker.js`，开发时也可直接将 `packages/gameplay/physics/src/worker.ts` 作为入口。主程序使用 `@crystal/physics`。将下表需要的文件从 `packages/gameplay/physics/node_modules/jolt-physics/dist/` 复制到 Worker 脚本旁，保留原名，另随附上层目录的 `LICENSE`。这两种构建已内嵌 WASM。

| 配置                 | 相对物理加载模块的动态导入路径              |
| -------------------- | ------------------------------------------- |
| 默认 `threads: 0`    | `./jolt-physics.wasm-compat.js`             |
| `threads: 1` 到 `16` | `./jolt-physics.multithread.wasm-compat.js` |

浏览器本地世界相对于包含加载器的 ESM 解析路径。可用 `moduleUrl` 指定可信的绝对或相对模块地址。多线程包会从自身目录再次加载同名 Worker 脚本。只有启用了物理的页面需要部署相应资源。

单线程 WASM 在专用 Worker 中即可运行，无需跨源隔离。内部多线程需要安全上下文、共享内存和 SIMD。页面响应配置 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: require-corp`，Worker 响应也配置相同的嵌入策略。若 `crossOriginIsolated` 为假，请使用默认模式。显式请求多线程失败时会报错。上游构建预建 16 个池线程，`threads` 只限制作业线程。每个模块实例的线性内存为 128 MiB。[Jolt 构建设置](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/CMakeLists.txt#L33-L79)与 [Emscripten 线程说明](https://emscripten.org/docs/porting/pthreads.html)提供部署细节。

## 验证

`pnpm test` 运行真实 WASM 测试。[浏览器测试](../packages/gameplay/physics/test/browser.mjs)导出 `verifyPhysicsWorker(context)`，接收 Playwright 浏览器上下文，在内存构建 ESM 并启动回环服务器，分别检查单线程、隔离多线程、超时、失败恢复、快照所有权及销毁。

## 接入 ECS

游戏先创建实体，用实体 ID 配置刚体，给需要同步的实体添加 `pose` 组件。随后安装 `game.use(physicsSystem(solver))`。本地与 Worker 共用同一个插件。首次推进前检查初始模拟步序号和步长。每次更新只推进一次 Jolt，由调度器等待结果。安装后交给插件独占推进与释放，不要另外对同一求解器调用 `step`。

在游戏中途首次加载或更换物理关卡，可以安装全新的求解器。其本地步号从 0 起算，插件以安装时的游戏步号为偏移量校验后续快照。`solver.inspect().tick` 显示本地步号，`collision` 的 `tick` 始终对应游戏步号。已经推进过的求解器必须与当前游戏步号一致。换入新关卡前先 `await game.unuse("physics")` 并按新关卡配置初始刚体，仍在世界中的 `staticBody` 会自动重新注册。

物理推进后的系统失败不会回滚 Jolt。重复尝试同一游戏步时，插件会在再次推进求解器之前报错。应从已知初始状态重建并回放有效输入。录制期间保持模块列表固定。

在 `input` 或 `update` 阶段调用 `events.emit(force, {type:"impulse", id, impulse:[1,0,0]})`。物理阶段验证返回的模拟步序号后，将位置与四元数写入链接的组件，并把观测到的接触通过 `collision` 事件交给 `late` 阶段。未配置 `watchContacts` 的刚体对仍会解算碰撞。完整示例见[物理与 ECS 集成测试](../packages/gameplay/physics/test/ecs.test.ts)。

## 运行时静态碰撞体

需要随[世界分区](partition.md)切换的平台、围墙或岩石，可通过 `staticBody` 组件交给 `physicsSystem`。以下示例中的地板在单元激活后出现，玩家离开时由分区清除。

```ts
import { Game } from "@crystal/core";
import { Partition, source } from "@crystal/partition";
import { createPhysics, physicsSystem, staticBody } from "@crystal/physics";
import { Memory } from "@crystal/resources";

const game = new Game();
const memory = new Memory();
const solver = await createPhysics({ memory, bodies: [] });
const cells = new Partition({
  memory,
  cellSize: 16,
  cells: [{ id: "pier", x: 0, z: 0 }],
  load: () => 8,
  activate({ world, create }, halfWidth) {
    world.set(create(), staticBody, {
      position: [8, -0.5, 8],
      shape: { type: "box", halfExtents: [halfWidth, 0.5, 8] },
    });
  },
});
game.use(cells).use(physicsSystem(solver));
game.world.set(game.world.create(), source, { x: 3, z: 5, radius: 0, target: "active" });
await game.step(2);
console.log(await solver.raycast([2, 1, 2], [0, -5, 0])); // 命中地板
game.world.singleton(source).x = 30;
await game.step();
console.log((await solver.inspect()).streamedBodies); // 0
await game.dispose();
```

`physicsSystem` 在每个 `physics` 阶段读取实体变动，先提交差量，再推进同一步的物理模拟。实体 ID 就是刚体 ID。需要更改碰撞体时，用 `world.set` 写入新的组件对象。原地修改嵌套数组或形状不会触发同步。移除组件或销毁实体会移除碰撞体。由分区提供的形状必须使用求解器的局部坐标，不能直接使用相机每帧变化的相对位置。

独立使用求解器时可直接调用 `await solver.updateStatics({ add: [{ id: 7, position: [0, 1, 0], shape: { type: "sphere", radius: 1 } }] })` 添加刚体，用 `await solver.updateStatics({ remove: [7] })` 卸载。安装 ECS 插件后统一通过组件操作，避免多个写入者。

- 支持盒、球、胶囊和静态三角网格的形状、位置、可选旋转、摩擦和恢复系数。新增静态体参与物理解算和射线查询。增删时会唤醒包围盒周围 5 厘米内的休眠体。静态体不占用初始刚体的快照槽，不接受运动命令，也不能动态加入 `watchContacts`。
- `updateStatics` 不推进时钟。单次调用先检查整批参数和容量，再创建新体，最后[移除并销毁旧体](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/Examples/proper_cleanup.html)。同一 ID 可以在同一批次内先列入 `remove` 再通过 `add` 替换。重复 ID、移除初始体或未知 ID、无效形状和容量超限都会拒绝整批。初始体、当前运行时静态体及本批新增项合计不能超过 10,240，计算峰值时包括待移除项。
- `inspect().bodyCount` 含全部刚体，`streamedBodies` 只计运行时静态体。每个运行时静态体额外预留 512 字节，标签为 `Jolt static record`，已计入 `estimatedJsBytes`。批次失败时归还临时预留。卸载时逐体释放记录，底层形状使用的堆空间归 Jolt 重用。分区清单的资产成本无需重复计入这些预留。

## 三角形地形与近地查询

`triangleMesh(...pieces)` 接收一个或多个[几何网格](geometry.md)，按引用的 XYZ 坐标合并重合顶点，丢弃着色属性，返回独立的碰撞数组。所有片段应先烘焙到同一局部坐标系。赛车的路面适合用连续低模带，渲染装饰可以分块。相接的不同静态刚体无法共享内部边，高速通过时可能被顶起。多个三角形片段可以先焊成一块路面再交给求解器。

```ts
import { plane } from "@crystal/geometry";
import { staticBody, triangleMesh } from "@crystal/physics";

const road = world.create();
world.set(road, staticBody, {
  position: [0, 0, 0],
  shape: triangleMesh(plane(40, 200)),
  friction: 1.2,
});
```

也可直接传入 `{ type: "mesh", positions: Float32Array, indices: Uint32Array }`。每个顶点紧密存放三项 XYZ，索引每三项一面。按 [Jolt 三角形约定](https://github.com/jrouwe/JoltPhysics/blob/master/Jolt/Physics/Collision/Shape/MeshShape.h)从正面看逆时针排列。只接受静态、无质量的网格。三角形退化、索引越界、非有限值、局部坐标绝对值大于一百万米、共享内存或只覆盖部分底层缓冲的数组都会被拒绝。碰撞用低模请避免极扁三角形、裂隙与重叠路面。单网格上限为 65,536 个顶点和 131,072 个三角形。初始化或一次增删请求合计最多 4 MiB 的网格数组。构造空间不足时应减少批次或简化几何。

调用方保留原数组，Worker 消息会复制数据，`Jolt mesh staging` 在初始化和增删期间按数组总字节预留，完成后归还。Jolt 三角形加速结构使用已预留的 WASM 堆，暂存和构建前均检查容量。宿主常驻数组和几何生成临时数据由宿主预算承担。用 `staticBody` 时通过替换组件提交变更，切勿原地修改已安装的形状。

`raycast(origin, direction, { exclude, backFaces })` 可跳过一个已有刚体并选择是否命中背面。默认忽略三角形背面。一次 `raycasts(rays)` 支持最多 256 条线段，结果按请求顺序排列。它们读取同一世界且不推进模拟。建议在 `late` 的异步系统里完成查询，避免与同一个 Worker 的 `step` 并发。

```ts
const [ground, wall] = await solver.raycasts([
  { origin: [0, 2, 0], direction: [0, -4, 0], exclude: actor },
  { origin: [0, 2, 0], direction: [0, 0, 5], backFaces: true },
]);
```

## 固定步姿态插值

给需要平滑显示的实体同时挂 `pose` 与 `previousPose`，初始值用同一组位置和旋转。物理阶段自动保存上一步的位置和四元数，`teleport` 当步切断历史。在 `draw` 内用 `interpolatePose(world, id, alpha)` 取线性位置与最短弧球面旋转。未挂 `previousPose` 时返回当前姿态。暂停检查、单步和屏幕截图可传 1 直接看当前步结果。插值仅供绘制和相机使用，游戏逻辑保持读取 `pose`。

```ts
import { interpolatePose, pose, previousPose } from "@crystal/physics";

const initial = { position: [0, 1, 0], rotation: [0, 0, 0, 1] } as const;
world.set(id, pose, { ...initial }).set(id, previousPose, { ...initial });
const { position, rotation } = interpolatePose(world, id, alpha);
```

## 四轮车辆

通过 `vehicles` 给动态刚体添加 [Jolt 原生轮式控制器](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/Examples/vehicle_wheeled.html)。每台车有独立悬挂、自动变速器、差速器、轮胎接触和驾驶输入。下例使用已创建的 `Engine<DriveCommand>`，道路和车辆处于同一个世界。车头指向局部 +Z，+Y 向上，+X 在驾驶员左侧。

```ts
import type { Engine } from "@crystal/engine";
import { plane } from "@crystal/geometry";
import {
  createPhysicsWorker,
  type DriveCommand,
  physicsSystem,
  pose,
  previousPose,
  previousWheels,
  triangleMesh,
} from "@crystal/physics";
import { controlOperations } from "@crystal/physics/agent";
import { controlSystem, driver } from "@crystal/physics/controls";

export async function installCar(engine: Engine<DriveCommand>) {
  const { world } = engine;
  const id = world.create();
  const road = world.create();
  const initial = { position: [0, 1, 0], rotation: [0, 0, 0, 1] } as const;
  const solver = await createPhysicsWorker(new URL("./physics-worker.js", import.meta.url), {
    memory: engine.resources,
    timeStep: 1 / engine.hz,
    bodies: [
      {
        id: road,
        motion: "static",
        position: [0, 0, 0],
        shape: triangleMesh(plane(30, 1000)),
        friction: 1.2,
      },
      {
        id,
        ...initial,
        motion: "dynamic",
        shape: { type: "box", halfExtents: [0.86, 0.25, 1.95] },
        mass: 1200,
        continuous: true,
      },
    ],
    vehicles: [{ id, drive: "all", torque: 650 }],
  });
  world.set(id, pose, { ...initial }).set(id, previousPose, { ...initial });
  world.set(id, previousWheels, null);
  world.set(id, driver, { throttle: 0, steer: 0 });
  engine.use(physicsSystem(solver));
  engine.use({ ...controlSystem(), operations: controlOperations(engine) });
  engine.send({ type: "drive", id, throttle: 1, steer: 0 });
  return id;
}
```

使用 `@crystal/physics/controls` 时，驾驶输入是完整状态，`throttle` 与 `steer` 在 −1 到 1 之间，油门负值用于倒车，转向正值向右。`brake`、`handbrake` 在 0 到 1 之间，省略为零。手刹只作用于后轮。每次 `engine.send` 在下一步替换 `driver`，松开或失焦时发送中性输入。控制插件会在 `input` 阶段逐步发出 `force`。也可以不使用控制插件，由游戏系统每个模拟步自行发送 `events.emit(force, { type: "drive", id, throttle, steer })`。ECS 中停发命令会在下一步释放控制，底层 `solver.step` 独立使用时则保留最后输入直到替换或传送。

`controlOperations(engine)` 是可选适配器。`physics.drive` 需要 write，参数为 `{ id, throttle, steer, brake?, handbrake? }`，仅接受挂有 `driver` 的实体。它通过相同的 `engine.send` 记录和回放。`physics.vehicle` 需要 read，参数为 `{ entities: [id] }`。把驾驶与游戏命令合并时使用 `controlSystem<Input>(input => input.kind === "car" ? input.command : undefined)`，再为 `controlOperations({ world, send: command => engine.send({ kind: "car", command }) })` 提供反向封装。

`late` 阶段可通过 `world.get(id, vehicleState)` 读取车况。独立求解器返回 `frame.vehicles`。车速 `speed` 是沿车头方向的有符号米每秒，乘 3.6 得到公里每小时。`velocity` 为世界速度，`gear` 是挡位，`rpm` 为引擎转速，`grounded` 是接地轮数。`wheels` 按左前、右前、左后、右后排列。每个车轮提供相对车身的中心 `position`、四元数 `rotation`、悬挂长度 `suspension`、转向角 `steer`、转动角 `spin`、角速度 `angularVelocity`、接地标记 `contact` 和横向滑移角 `slip`。角度用弧度。渲染轮胎时令轮轴沿局部 X，再把轮姿态左乘车身世界矩阵。车身与护栏碰撞使用 `watchContacts`，轮胎接触使用 `contact`。

平滑轮姿时，像示例一样给车辆挂上 `previousWheels`，初始值用 `null`。每个启用的实体保留前一固定步的一组轮胎遥测，未启用的实体只持有当前步。用 `interpolateWheels(world, id, alpha)` 读取车身局部的轮心与旋转，使用和 `interpolatePose` 相同的 `alpha`，暂停时传 1。车轮仍按物理顺序排列。开始模拟前没有遥测时返回 `undefined`。未启用、首帧和传送时直接返回当前轮姿。端点可能复用 ECS 原数据，按只读处理。

轮心按悬挂位置线性插值。旋转先扣除轮轴自转，插值转向后再加回当前比例的转角。固定步内可转过半圈以上，算法根据上一步的角速度和步长估算经过的整圈数，再以实际起止角为准。若一次物理步内的转速变化使预测误差超过半圈，旋转方向仍可能判错。此时可提高物理更新频率。

发生坠落或偏离赛道时，在 `update` 阶段发送 `events.emit(force, { type: "teleport", id, position, rotation })`，把车身中心放在检查点上方约一米并对齐路面。默认清空车速、方向盘、轮速与引擎状态。设置 `preserveSpeed: true` 时，保留原有纵向速度并沿新车头重新定向。两种传送都会切断插值历史。若希望重生后停车，也需把 `driver` 改为中性，防止下一步重新加速。传送本身不重建物理世界。

| 调校项                                              | 默认值和用途                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `wheelBase`、`track`、`anchorY`                     | 轴距 2.8 米、轮距 1.6 米、悬挂支点相对车身高度 −0.2 米。                                                                 |
| `radius`、`width`、`wheelCast`                      | 半径 0.35 米、宽度 0.24 米。默认 `sphere` 沿悬挂方向扫球，可选 `ray` 和 `cylinder`。                                     |
| `suspension`、`frequency`、`damping`                | 行程 [0.18, 0.5] 米，频率 2.2 Hz，阻尼比 0.7。                                                                           |
| `drive`、`torque`、`brakeTorque`、`handbrakeTorque` | 默认 `all` 四驱，可选 `front` 或 `rear`。三个扭矩上限分别为 650、2200 和 3800 牛米。                                     |
| `steer`、`steerRate`、`steerFade`                   | 低速最大 0.55 弧度，归一化转向每秒最多变化 2.8。转向输入按 `1 / (1 + (speed / steerFade)²)` 缩小，默认每秒 10 米时减半。 |
| `antiRoll`、`centerDrop`、`maxRoll`、`grip`         | 防倾杆刚度 3500，重心下移 0.46 米，俯仰与侧倾限制 0.5 弧度，轮胎抓地峰值 1.55，实际抓地还受路面摩擦影响。                |

建议先以 60 Hz 和连续碰撞测试焊接后的低模道路，再按车重、坡度和弯道半径调整。默认值针对示例车身调校，车身过高或过窄仍可能失稳。最多 64 辆车，每辆绑定一个三维动态刚体，不能为传感器。每辆额外估算 4096 字节常驻 JS 载荷和每份快照 1024 字节轮组遥测，Jolt 内部约束开销在已有堆内。`inspect().vehicleCount` 返回车辆数量。卸载时先撤除输入模块，再卸载 `physics`，物理模块会剥离 `vehicleState` 并释放控制器，游戏负责删除自己创建的实体。参考[驾驶录像](../packages/gameplay/physics/test/drive.test.ts)、[高速转向与护栏碰撞](../packages/gameplay/physics/test/vehicle.test.ts)和[浏览器多车负载](../packages/gameplay/physics/test/vehicle.mjs)。

## 第三人称角色

`characters` 为角色创建 [Jolt CharacterVirtual](https://github.com/jrouwe/JoltPhysics.js/blob/4a180925b90660a19b75ae576bd8abca6673bf71/Examples/character_virtual.html)。位置和 `pose` 都以脚底为原点，局部 +Z 朝前。角色与刚体共享 ID 空间，直接在 `characters` 填写实体 ID。每个固定步先求解角色的接地、移速、转身、跳跃和跨阶，再推进同一世界的刚体。

```ts
import type { Engine } from "@crystal/engine";
import {
  characterState,
  createPhysicsWorker,
  physicsSystem,
  pose,
  previousPose,
  type WalkCommand,
} from "@crystal/physics";
import { characterOperations } from "@crystal/physics/agent";
import { controlSystem, walker } from "@crystal/physics/controls";

export async function installCharacter(engine: Engine<WalkCommand>) {
  const { world } = engine;
  const id = world.create();
  const floor = world.create();
  const initial = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
  const solver = await createPhysicsWorker(new URL("./physics-worker.js", import.meta.url), {
    memory: engine.resources,
    timeStep: 1 / engine.hz,
    bodies: [
      {
        id: floor,
        motion: "static",
        position: [0, -0.5, 0],
        shape: { type: "box", halfExtents: [30, 0.5, 30] },
      },
    ],
    characters: [{ id, position: initial.position, speed: 5, stepHeight: 0.35 }],
  });
  world.set(id, pose, { ...initial }).set(id, previousPose, { ...initial });
  world.set(id, walker, { x: 0, z: 0 });
  engine.use(physicsSystem(solver));
  engine.use({ ...controlSystem(), operations: characterOperations(engine) });
  engine.send({ type: "walk", id, x: 1, z: 0, yaw: 0, pace: 1.2, jump: true });
  return { id, solver, state: () => world.get(id, characterState) };
}
```

`walk` 输入使用世界坐标，`x`、`z` 各在 −1 至 1 之间，合向量长度限制为 1。把摇杆方向先按相机朝向旋转到世界 XZ 平面，再用 `engine.send` 入队。松开或失焦时发送 `{ type: "walk", id, x: 0, z: 0 }`。默认面向移动方向，指定 `yaw` 弧度可面向目标侧移，零朝 +Z，正值转向 +X。`pace` 取 0 至 4，默认为 1，用于走跑切换。`jump: true` 在着地时触发一次，按键按下沿发送即可。同一步的多次 `engine.send` 采用最后一份方向和朝向，保留任意一次起跳请求，空中请求会被消费。

`controlSystem()` 在 `input` 阶段读取带 `walker` 的实体。若同场有车辆，一个 `Engine<ControlInput>` 和一个控制插件即可处理两种输入，`ControlInput` 从 `@crystal/physics/controls` 导入。操作表可合并为 `[...controlOperations(engine), ...characterOperations(engine)]`。角色操作中的 `physics.walk` 需 write，只接受挂有 `walker` 的实体，参数与 `walk` 命令一致，省略 `type`。`physics.character` 需 read，用 `{ entities: [id] }` 查询。两条输入通路都使用游戏时钟和录像。游戏可自行在 `update` 逐步发送 `events.emit(force, { type: "walk", id, x, z })` 来驱动 NPC。停止发送或移除 `walker` 后，物理插件在下一步提交中性输入，角色按加速度减速。

在 `late` 阶段读取 `characterState`。独立求解器提供 `frame.characters`。其中 `grounded` 表示有可行走的支撑，`steep` 表示脚下坡度过陡，`ground` 是支撑物 ID 或 `null`，`groundNormal` 在空中回退为 +Y。`velocity` 是按该步脚底实际位移计算的世界速度，包含平台运动。可用水平速度驱动[步行动画](animation.md)，贴墙停止时不会继续播放跑步。相机应跟随插值后的 `pose`，可以从角色胸口向预期相机位置发射 `raycast`，使用 `{ exclude: id }` 排除角色自身。需要查询时在异步 `late` 系统等待射线结果。

| 选项                                       | 默认值与含义                                                         |
| ------------------------------------------ | -------------------------------------------------------------------- |
| `height`、`radius`                         | 胶囊全高 1.8 米，半径 0.35 米。高度至少为直径加 0.01 米。            |
| `yaw`、`turnRate`                          | 初始偏航 0 弧度，沿最短弧每秒最多转 12 弧度。                        |
| `speed`、`acceleration`、`airAcceleration` | 基础速度 5 米每秒，地面与空中加速度分别为 36 和 9 米每二次方秒。     |
| `jumpSpeed`、`stepHeight`、`floorSnap`     | 起跳速度 5.5 米每秒，允许向上探测台阶 0.35 米、向下吸附地面 0.4 米。 |
| `maxSlope`、`mass`、`strength`             | 最大可行走坡角 0.8 弧度，质量 75 千克，推力上限 100 牛。             |

世界重力须沿 −Y。最多配置 64 个角色。每个角色占用一个内部运动学胶囊，半径比角色小 0.035 米，计入 `inspect().bodyCount` 和刚体预算，角色数量看 `inspect().characterCount`。内胶囊提供射线与刚体交互，`watchContacts` 同时观察角色主动接触。多个角色按配置顺序更新。地块使用 `staticBody` 时，支撑物增删会刷新接地状态。跨阶还需要前方和头顶的空间，跳跃、斜坡与高速移动应在最终碰撞几何上调试。

角色只接受 `walk` 和 `teleport`。重生时传脚底目标位置与可选的绕 Y 轴四元数。传送清空运动和插值历史，持续按住的 `walker` 会在下一步重新发出输入。移除 `pose` 后下一步解除遥测关联。角色和车辆在创建求解器时定义，销毁 ECS 实体只解除链接，切换场景时卸载 `physics.controls` 与 `physics` 才会释放整个求解器。可参阅[坡面、跨阶和多角色测试](../packages/gameplay/physics/test/character.test.ts)、[输入与回放](../packages/gameplay/physics/test/walk.test.ts)和[角色推动车辆的浏览器测试](../packages/gameplay/physics/test/character.mjs)。
