import { type Color, type Sprite, SpriteBatch } from "@crystal/2d";
import { TextAtlas, UI, type UINode } from "@crystal/2d/ui";
import type { Frame, World } from "@crystal/engine";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import { pose } from "@crystal/physics";
import { type Assets, sans, serif } from "./art.ts";
import { goal, keys, type Round, round, status } from "./game.ts";
import { arrange, type Layout } from "./layout.ts";
import { chromeBall, counter, fringe, haze, poster } from "./poster.ts";
import { center, hz, sides, target } from "./table.ts";

const gold: Color = [1, 0.736, 0.332, 1],
  ivory: Color = [1, 0.94, 0.794, 1],
  muted: Color = [0.72, 0.8, 0.82, 1];
const dim: Color = [0.82, 0.62, 0.33, 0.33],
  teal: Color = [0.058, 0.174, 0.232, 0.93],
  red: Color = [0.77, 0.202, 0.108, 1];
const bindings = { launch: "SPACE", left: "A", right: "D", restart: "R" };
const targetText = `目标 ${goal.toLocaleString("en-US")}`;
const returnText = (state: Round) => `拨板回击  ${state.returned ? 1 : 0}/1`;
type GameState = ReturnType<typeof status>;

function graphics({ textures }: Assets) {
  const digits = counter(textures);
  const moon = poster(textures);
  const ball = chromeBall(textures);
  const edge = fringe(textures);
  const glow = haze(textures);
  return { digits, moon, ball, edge, glow };
}

type Images = ReturnType<typeof graphics>;
function type(atlas: TextAtlas, output: Sprite[]) {
  return (
    content: string,
    x: number,
    y: number,
    size: number,
    color = ivory,
    align: "center" | "left" | "right" = "center",
    spacing = 0,
    font = sans,
  ) => {
    const item = atlas.label(content, x, y, {
      size,
      color,
      align,
      font,
      weight: 700,
      letterSpacing: spacing,
    });
    item.y -= item.height / 2;
    output.push(item);
    return item;
  };
}
type Label = ReturnType<typeof type>;

function points(
  out: Sprite[],
  images: Images,
  state: Round,
  x: number,
  y: number,
  w: number,
  showProgress = true,
) {
  const width = w / 6,
    height = (width * 80) / 48;
  const score = String(state.score).padStart(6, "0");
  for (let i = 0; i < 6; i++) {
    out.push({
      x: x + i * width,
      y,
      width,
      height,
      texture: images.digits,
      source: { x: Number(score[i]) * 96, y: 0, width: 96, height: 160 },
    });
  }
  if (!showProgress) return;
  const bar = { x: x + 3, y: y + height + 10, width: w - 6, height: 3 };
  out.push({ ...bar, color: dim });
  if (state.score)
    out.push({ ...bar, width: bar.width * Math.min(1, state.score / goal), color: gold });
}

function remaining(
  out: Sprite[],
  images: Images,
  state: Round,
  x: number,
  y: number,
  size: number,
) {
  for (let i = 0; i < 3; i++) {
    out.push({
      texture: images.ball,
      x: x + (2 - i) * size * 1.2,
      y,
      width: size,
      height: size,
      opacity: i < state.balls ? 1 : 0.16,
    });
  }
}

function desktop(view: Layout, state: Round, images: Images, out: Sprite[], label: Label) {
  const { left, x, y, scale: s, h } = view;
  out.push({
    x: left - 183 * s,
    y: (h - 540 * s) / 2 - 15 * s,
    width: 366 * s,
    height: 540 * s,
    texture: images.moon,
  });
  label(targetText, x + 2 * s, y + 12 * s, 19 * s, ivory, "left", 1.5 * s);
  label(
    returnText(state),
    x + 265 * s,
    y + 13 * s,
    16 * s,
    state.returned ? gold : muted,
    "right",
    s,
  );
  points(out, images, state, x, y + 42 * s, 265 * s);
  label("剩余弹珠", x + 2 * s, y + 171 * s, 17 * s, ivory, "left", 2 * s);
  remaining(out, images, state, x + 160 * s, y + 155 * s, 31 * s);
  out.push({ x, y: y + 220 * s, width: 265 * s, height: 1, color: dim });
  out.push({
    x: x + 128 * s,
    y: y + 216 * s,
    width: 8 * s,
    height: 8 * s,
    color: gold,
    rotation: Math.PI / 4,
  });
}

function compact(view: Layout, state: Round, images: Images, out: Sprite[], label: Label) {
  const { w, margin } = view;
  const width = Math.min(w - 32, 460);
  const x = (w - width) / 2;
  const span = Math.min(218, width * 0.54, (margin - 50) * 2.7);
  const y = 42 + (margin - 42 - (span * 80) / 288) / 2;
  label("宵祭", w / 2, 23, 23, ivory, "center", 3, serif);
  points(out, images, state, x, y, span);
  const mid = (42 + margin) / 2;
  label(targetText, x + width, mid - 14, 13, gold, "right", 1);
  label(returnText(state), x + width, mid + 4, 13, state.returned ? gold : ivory, "right", 1);
  remaining(out, images, state, x + width - 68, mid + 14, 20);
}

function buttons(
  ui: UI,
  view: Layout,
  state: GameState,
  atlas: TextAtlas,
  out: Sprite[],
  label: Label,
) {
  const { phone, scale: s, w, h } = view;
  const nodes: UINode[] = [];
  for (const { x, y, width, height, label: caption, key } of view.buttons) {
    const lit = key === "launch" ? state.power > 0 : key !== "restart" && state.bats[key] > 0;
    const end = state.phase === "lost" || state.phase === "won";
    if (!phone) label(caption, x + 2 * s, y + height * 0.5, 16 * s, lit ? gold : ivory, "left", s);
    const node: UINode = { id: key, interactive: true, x, y, width, height };
    const frame = phone
      ? { x: 0, y: 0, width, height }
      : { width: 77 * s, height: 36 * s, x: width - 77 * s, y: height * 0.5 - 18 * s };
    const primary = key === "launch" && (state.phase === "ready" || end);
    const meter = key === "launch" && state.power > 0;
    const control: UINode = {
      ...frame,
      id: `${key}-key`,
      radius: phone ? 9 : 7 * s,
      label: phone ? (primary && end ? "再来一局" : meter ? "松开发射" : caption) : bindings[key],
      fill: lit ? gold : primary ? red : teal,
      stroke: primary ? gold : dim,
      strokeWidth: 1.25,
      text: {
        color: lit ? teal : ivory,
        size: phone ? 16 : (key === "launch" ? 12 : 16) * s,
        weight: 800,
        letterSpacing: 1,
        font: phone ? sans : "Arial,sans-serif",
      },
    };
    node.children = [control];
    node.direction = "overlay";
    nodes.push(node);
  }
  ui.layout(
    { id: "controls", direction: "overlay", children: nodes },
    { x: 0, y: 0, width: w, height: h },
  );
  out.push(...ui.sprites(atlas));
}

function effects(
  world: World,
  view: Layout,
  matrix: Float32Array,
  tick: number,
  glow: GPUTexture,
  out: Sprite[],
  label: Label,
) {
  const { w, h, extent } = view;
  const size = h / extent;
  function project(p: Vec3) {
    const [a, b] = transformPoint(matrix, p);
    return { x: ((a + 1) * w) / 2, y: ((1 - b) * h) / 2 };
  }
  function bloom(p: Vec3, strength: number, opacity: number) {
    const { x, y } = project(p);
    const d = strength * size;
    out.push({ texture: glow, x: x - d / 2, y: y - d / 2, width: d, height: d, opacity });
  }
  for (const side of sides)
    for (let i = -9; i <= 9; i += 2) {
      bloom([side * 6.193, 0.951 * i, 0.54], 1.05, 0.51 + 0.32 * Math.cos(i * 0.7 + tick * 0.044));
    }
  world.query(target, pose).each((_, pad, p) => {
    const [x, y] = p.position;
    const age = (tick - pad.hit) / hz;
    const focus: Vec3 = [x, y, 0.67];
    if (pad.lit) bloom(focus, 2.4, 0.52);
    if (age > 0.71) return;
    bloom(focus, 3, 1 - age / 0.71);
    const point = project([x, y + age * 1.96, 1.3]);
    const value = `+${pad.points}`;
    const opacity = 1 - (age / 0.71) ** 3;
    const d = Math.min(32, Math.max(17, 0.66 * size));
    label(value, point.x + 1, point.y + 2, d, teal).opacity = opacity;
    label(value, point.x, point.y, d, gold).opacity = opacity;
  });
  plateLabel(out, label, world.singleton(round), project([center, -8.99, 0.37]), size);
}
function plateLabel(
  out: Sprite[],
  label: Label,
  state: Round,
  plate: { x: number; y: number },
  size: number,
) {
  if (state.power) {
    out.push({
      x: plate.x - 2 * size,
      y: plate.y - 0.2 * size,
      width: 4 * size * state.power,
      height: 0.4 * size,
      color: gold,
    });
  } else {
    const caption =
      state.phase === "ready"
        ? "PULL  ◆  START"
        : state.phase === "lost"
          ? "FINISH"
          : `BALL   0${4 - state.balls}`;
    label(
      caption,
      plate.x,
      plate.y,
      0.294 * size,
      gold,
      "center",
      0.061 * size,
      "Arial,sans-serif",
    );
  }
}

function finale(view: Layout, state: Round, images: Images, out: Sprite[], label: Label) {
  const won = state.phase === "won";
  const { w, h } = view,
    s = Math.min(1.3, w / 370, h / 610),
    x = w / 2,
    y = h / 2;
  out.push({ x: 0, y: 0, width: w, height: h, color: [0.017, 0.041, 0.089, 0.61] });
  out.push({
    x: x - 154 * s,
    y: y - 120 * s,
    width: 308 * s,
    height: 240 * s,
    color: teal,
    radius: 14 * s,
    stroke: gold,
    strokeWidth: 2 * s,
  });
  label(won ? "祭鼓齐鸣" : "弹珠用尽", x, y - 57 * s, 37 * s, ivory, "center", 5 * s, serif);
  label(
    won ? "CLEAR" : "GAME OVER",
    x,
    y - 96 * s,
    12 * s,
    gold,
    "center",
    5 * s,
    "Arial,sans-serif",
  );
  points(out, images, state, x - 101 * s, y - 13 * s, 202 * s, false);
  const missed = !state.returned && state.score >= goal;
  if (missed) label("分数达标，还需拨板回击", x, y + 61 * s, 15 * s, gold);
  label(
    view.phone ? "轻触再来一局" : "按 R 再来一局",
    x,
    y + (missed ? 90 : 79) * s,
    16 * s,
    ivory,
  );
}

export function display(assets: Assets, world: World) {
  const { device, format, memory } = assets;
  const atlas = assets.own(new TextAtlas(device, 1536, 2, memory));
  const ui = new UI();
  const batch = assets.own(new SpriteBatch(device, format, "linear", memory));
  const images = graphics(assets);
  let view = arrange(innerWidth, innerHeight);
  return {
    hit(x: number, y: number) {
      const id = ui.hit(x, y);
      return keys.find((key) => key === id);
    },
    draw({ encoder, view: targetView, tick }: Frame, matrix: Float32Array) {
      if (view.w !== innerWidth || view.h !== innerHeight) {
        atlas.clear();
        view = arrange(innerWidth, innerHeight);
      }
      const { w, h, phone } = view;
      const state = world.singleton(round);
      const out: Sprite[] = [];
      const label = type(atlas, out);
      const width = Math.min(w * 0.282, 424),
        height = width * 0.601;
      out.push(
        { texture: images.edge, x: 0, y: 0, width, height, opacity: 0.55 },
        {
          texture: images.edge,
          x: w - width,
          y: h - height,
          width,
          height,
          rotation: Math.PI,
          opacity: 0.55,
        },
      );
      effects(world, view, matrix, tick, images.glow, out, label);
      if (phone) compact(view, state, images, out, label);
      else desktop(view, state, images, out, label);
      buttons(ui, view, status(world), atlas, out, label);
      if (state.phase === "won" || state.phase === "lost") finale(view, state, images, out, label);
      batch.render(encoder, targetView, w, h, out);
    },
  };
}
