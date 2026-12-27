# 自绘仪表与 HUD

共用[精灵批次](2d.md)即可绘制转速、计时、血条和技能冷却。实时弧线与渐变走 WebGPU，复杂固定图形可先在离屏画布绘制一次。文字、图标和控件都由同一个 WebGPU 目标显示，无需额外 DOM。

## 一只会变化的表

下面的 HUD 采用 1280 × 720 逻辑坐标，在 2560 × 1440 的目标上绘制。传入与场景一致的单采样视图，放在后处理之后，省略 `clear` 保留场景颜色。

```ts
import { SpriteBatch, SpriteTextures } from "@crystal/2d";
import { iconAtlas, VectorPaint } from "@crystal/2d/vector";
import { damp, digits, TextAtlas } from "@crystal/2d/ui";

const { device, format } = engine.surface;
const batch = new SpriteBatch(device, format, "linear", engine.resources);
const paint = new VectorPaint(batch);
const atlas = new TextAtlas(device, 1024, 2, engine.resources);
const textures = new SpriteTextures(device, engine.resources);
const icons = iconAtlas(
  textures,
  {
    bolt: "M13 1 L3 14 H11 L9 23 L21 10 H13 Z",
    shield: "M12 1 Q18 5 22 5 V11 Q22 19 12 23 Q2 19 2 11 V5 Z",
  },
  3,
);

const mint = [0.3, 1, 0.89, 1] as const;
const slate = [0.09, 0.17, 0.21, 1] as const;
const gauge = {
  x: 1100,
  y: 555,
  radius: 110,
  thickness: 13,
  start: Math.PI * 0.75,
  sweep: Math.PI * 1.5,
  segments: 48,
  gap: 0.12,
};
const track = paint.arc({ ...gauge, from: slate });
const bolt = icons.icon("bolt", 1088, 585);

// 在已有固定步内更新显示值。dt 和半衰期都用秒。
function rpmDisplay(previous: number, rpm: number, dt: number) {
  return damp(previous, rpm, dt, 0.055);
}

function draw(encoder: GPUCommandEncoder, view: GPUTextureView, rpm: number, speed: number) {
  const arc = paint.arc({ ...gauge, from: mint, to: [1, 0.42, 0.18, 1], progress: rpm / 9000 });
  const readout = digits(atlas, Math.round(speed), 1100, 514, {
    size: 46,
    cell: 32,
    align: "center",
    weight: 800,
  });
  return batch.render(encoder, view, 1280, 720, [track, arc, bolt, ...readout]);
}

function dispose() {
  textures.destroy();
  atlas.destroy();
  batch.destroy();
}
```

- `VectorPaint` 通过 `@crystal/2d/vector` 单独导入，每个批渲染器只需创建一次。弧线和渐变各占一个精灵，连续绘制共用材质。颜色分量为 0 到 1，按两组 RGBA8 编码。可更改返回精灵的 `opacity`、`layer`、`clip` 和变换。保留原有的 `color`、`data` 和 `material`。
- 弧线以 `x, y` 为圆心。`radius` 是外半径，`thickness` 向内延伸，取半径值时成为扇形。`start` 和 `sweep` 为弧度，零度朝右，正值顺时针。扫描角的绝对值大于零且最多一周。`progress` 裁到 0 至 1，渐变和切段仍以完整弧长为准。`segments` 为 1 至 2048 的整数，`gap` 为每段留空比例，范围 0 至 0.99。
- `paint.gradient(rect, from, to, "horizontal")` 从左向右渐变。也可选 `"vertical"` 从上到下，或 `"radial"` 由中心向边缘渐变。血条可用 `{ ...gradient, clip: { ...rect, width: rect.width * health } }` 保持满血时的配色位置，`health` 由调用方限制在 0 到 1。
- `digits` 的 y 坐标和普通标签一样是上边沿。数字、正负号和空格占一格，点、逗号和冒号占半格。默认格宽取 0 的文字宽度。使用 `String(score).padStart(6, "0")` 或右对齐避免计分时左右跳动。字形按字体样式复用，数字更新无需为每个读数分配图集区域。
- `damp` 每经过一个半衰期让显示值与目标值的距离减半。把显示值保存在已有组件中。需要精确还原时使用固定步长，瞬时跳转或重置可直接采用目标值。

## 路径与图标

`iconAtlas` 接受 24 × 24 坐标系中的路径字符串，按白色填充，绘制时可用精灵的 `color` 着色。自定义回调可用渐变、贝塞尔曲线和描边。每个图标独立裁剪，外圈各留一个纹素。密度默认为 2，即每格有效区域为 48 × 48 纹素。大图与小图宜分开建图集，按最大显示尺寸选择密度。

```ts
const trails = iconAtlas(
  textures,
  {
    hairpin(ctx) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#89ffeb";
      ctx.beginPath();
      ctx.moveTo(2, 20);
      ctx.bezierCurveTo(4, 4, 18, 1, 21, 8);
      ctx.quadraticCurveTo(23, 16, 9, 15);
      ctx.stroke();
    },
  },
  8,
);
const route = trails.icon("hairpin", 20, 20, 96);
```

`icon` 的位置是左上角。地图底图可固定，车辆位置另画一个可旋转的精灵。卸载时用 `textures.release(trails.texture)` 或统一调用 `textures.destroy()`。图集预算和实例缓冲区计入宿主的 `resources.status`。

## 焦点与操作权限

`ui.key("ArrowRight")` 在可用的控件中按位置寻找右侧邻居，优先对齐当前行。无焦点时方向键先选第一个可用控件，到了边界停留。Tab 和 Shift+Tab 按布局顺序循环。每个触点通过 `ui.pointer(type, x, y, pointerId)` 独立按压和松开，触点取消时传 `"cancel"`。鼠标省略最后一个参数。多触点下 `hovered` 和 `pressed` 返回最早仍有对应状态的指针所指的控件。

若游戏已有[输入映射](input.md)，把方向按钮和激活键都映射为相同的键名。摇杆可设置阈值，避免在同一个方向的每次模拟量变化时都移动焦点。

```ts
import { InputMap } from "@crystal/input";

const boost = () => engine.send({ type: "boost" });
const input = new InputMap<string>(({ action, down }) => {
  if (down && ui.key(action) === "boost") boost();
}).add({
  name: "hud",
  bindings: [
    { control: "button:12", action: "ArrowUp" },
    { control: "button:13", action: "ArrowDown" },
    { control: "button:14", action: "ArrowLeft" },
    { control: "button:15", action: "ArrowRight" },
    { control: "axis:0+", action: "ArrowRight", threshold: 0.5 },
    { control: "button:0", action: "Enter" },
    { control: "key:Enter", action: "Enter" },
  ],
});
```

用宿主已有的输入采样更新 `input`。把玩家与智能体接到同一个动作回调，可沿用已有 ECS 输入校验和回放边界。安装了可选的 `@crystal/agent` 后，按需注册以下操作。

```ts
import { uiOperations } from "@crystal/2d/ui/agent";

engine.use({
  name: "hud-controls",
  operations: uiOperations(ui, { actions: { boost } }),
});
```

- `ui.tree` 要求 `read`。它返回布局顺序的可见节点，含 ID、父 ID、裁剪后矩形、焦点、禁用和动作可用状态。默认每页 16 项，`limit` 最大 64，下一页把返回的 `nextOffset` 作为 `offset`。超过 128 个 UTF-16 代码单元的 ID 会略过。ID 应使用固定且不含隐私的信息。文字默认省略，显式设置 `labels: true` 时每项最多返回 128 个代码单元。
- `ui.activate({ id: "boost" })` 要求 `write`。只有配置了动作才注册此操作。执行前再次检查节点可见、可交互且未禁用。可见性按布局裁剪判定，模态界面应禁用底层控件。操作返回 `activated`，未授权给该 ID 的动作、失效控件以及回调返回 `false` 或 `{ queued: false }` 时均为假。成功排队的输入在后续游戏步处理。
- 使用[已有的三个 Agent 入口](agent.md)查找、描述和调用操作。通过 `await engine.unuse("hud-controls")` 卸载。仅需本地查询时，用 `ui.entries()` 和 `ui.canActivate(id)`。

[仪表测试](../packages/render/2d/test/ui/instruments.ts)和[静态路径](../packages/render/2d/test/ui/engraving.ts)展示 2560 × 1440 的排版、曲线、发光换挡灯和分段转速表。运行 `pnpm test:gpu` 会在真实设备上用合成车速读回像素并检查绘制批次和资源回收。测试不测车辆物理或游戏帧率。
