import type { Color, Sprite, SpriteTextures } from "@crystal/2d";
import { TextAtlas, type TextStyle, type UI, type UINode } from "@crystal/2d/ui";
import type { Memory } from "@crystal/engine";
import { showControls } from "@crystal/example-sound";
import { sticker } from "./actors.ts";
import type { Art } from "./fauna.ts";
import { icons } from "./icons.ts";
import { tau } from "./paint.ts";
import { reefs, type Snapshot } from "./play.ts";
import type { View } from "./view.ts";

function metrics(view: View) {
  const { width, height, portrait, unit } = view;
  const compact = width < 760 || height < 540 || portrait;
  const u = compact
    ? Math.min(1.12, Math.max(0.74, width / (portrait ? 430 : 880)), height / 500 + 0.17)
    : Math.max(0.73, unit);
  const side = Math.max(40, 46 * u);
  const inset = compact ? Math.round(15 * u) : 32 * u;
  const top = compact ? 14 * u : 25 * u;
  const y = Math.max(top + side / 2, 45 * u);
  const right = width - inset;
  const size = 88 * u;
  return { u, compact, side, inset, y, right, size };
}

function belowHome(view: View) {
  return view.width < 700 || (view.portrait && view.width < 780);
}

export function soundButton(view: View) {
  const { side, inset, y, right, u } = metrics(view);
  const below = belowHome(view);
  return {
    size: side,
    x: below ? inset : right - 3 * side - 20 * u,
    y: y - side / 2 + (below ? 65 * u : 0),
  };
}

export function layout(ui: UI, view: View, mode: Snapshot["mode"]) {
  const { width, height } = view;
  const { side, inset, y, right, u, size } = metrics(view);
  const button = (id: string, x: number, y: number, w = side, h = w): UINode => ({
    id,
    interactive: true,
    x: x - w / 2,
    y: y - h / 2,
    width: w,
    height: h,
    radius: h / 2,
    hover: { fill: [0.3, 1, 1, 0.15] },
    focus: { stroke: [1, 0.91, 0.49, 1], strokeWidth: 2 },
    pressed: { fill: [1, 1, 1, 0.32] },
  });
  const home = button("home", inset + side / 2, y);
  home.interactive = false;
  const controls = [
    button("pause", right - side / 2, y),
    button("restart", right - side * 1.5 - 10 * u, y),
    button("dash", right - size / 2, height - inset - size / 2, size),
  ];
  const overlayY = height / 2 + Math.min(100 * u, height * 0.23);
  const modal = [
    button(
      mode === "paused" ? "pause" : "restart",
      width / 2,
      overlayY,
      198 * u,
      Math.max(42, 54 * u),
    ),
  ];
  if (mode === "paused")
    modal.push(button("restart", width / 2, overlayY + 53 * u, 130 * u, Math.max(40, 40 * u)));
  ui.layout(
    {
      id: "screen",
      direction: "overlay",
      children: [home, ...(mode === "swimming" ? controls : modal)],
    },
    { x: 0, y: 0, width, height },
  );
}

const shellCount = reefs.reduce((sum, reef) => sum + reef.shells.length, 0);
const sans = '"Noto Sans CJK SC","PingFang SC",system-ui,sans-serif';
const serif = '"Noto Serif CJK SC","Songti SC",serif';
const gold: Color = [1, 0.91, 0.56, 1];
const foam: Color = [0.93, 1, 0.96, 1];
const shade: Color = [0.02, 0.1, 0.22, 0.99];
const mint: Color = [0.62, 1, 0.93, 1];

function words(atlas: TextAtlas, labels: Sprite[], u: number) {
  return (text: string, x: number, y: number, size: number, style: TextStyle = {}) => {
    const sprite = atlas.label(text, x, y, {
      font: sans,
      align: "center",
      size: size * u,
      weight: 700,
      color: foam,
      ...style,
    });
    sprite.y -= sprite.height / 2;
    labels.push({ ...sprite, y: sprite.y + 1.95 * u, color: shade, opacity: 0.88 }, sprite);
    return sprite;
  };
}
type Label = ReturnType<typeof words>;
type Icons = ReturnType<typeof icons>;

function info(sprites: Sprite[], art: Art, icon: Icons, label: Label, view: View, state: Snapshot) {
  const { width } = view;
  const { u, side, inset, y, right } = metrics(view);
  const small = width < 960;
  const mobile = view.portrait && width < 780;
  const x = inset + side;
  const mid = mobile ? width * 0.33 : width / 2;
  const stage = mobile ? y + 65 * u : y - 4 * u;
  const title = small ? 0.72 : 0.94;
  const scale = title * u;
  sprites.push(sticker(icon.texture, icon.title, x + 78 * scale, y, scale));
  const hearts = small ? x + 145 * scale + 17 * u : x + 179 * u;
  for (let i = 0; i < 3; i++) {
    const heart = sticker(
      icon.texture,
      icon.life,
      hearts + i * (small ? 29 : 37) * u,
      y,
      small ? 0.66 * u : 0.82 * u,
    );
    if (i >= state.hearts) {
      heart.color = [0.25, 0.51, 0.87, 0.74];
    }
    sprites.push(heart);
  }
  const markY = stage + 27 * u;
  sprites.push(sticker(icon.texture, icon.path, mid, markY, u));
  for (let i = 0; i < reefs.length; i++) {
    const gem = sticker(
      icon.texture,
      icon.mark,
      mid + (i - 1) * 20 * u,
      markY,
      (i + 1 === state.stage ? 1.04 : 0.66) * u,
    );
    if (i + 1 > state.stage) gem.color = [0.5, 1, 1, 0.73];
    sprites.push(gem);
  }
  label(reefs[state.stage - 1].name, mid, stage - 2 * u, 26, {
    font: serif,
    weight: 900,
    letterSpacing: 3 * u,
  });
  const shift = showControls() && !belowHome(view) ? side + 10 * u : 0;
  const counterX = mobile ? width * 0.715 : right - side * 2 - 89 * u - shift;
  const counterY = mobile ? stage : y;
  const pulse = state.bursts.reduce(
    (n, b) => (b.kind === "shell" ? Math.max(n, 1 - b.age * 2) : n),
    0,
  );
  sprites.push(
    sticker(art.texture, art.shell, counterX - 40 * u, counterY, (0.61 + pulse * 0.08) * u),
  );
  label(String(state.collected), counterX, counterY, 29, { color: gold, weight: 900 });
  label("/", counterX + 21 * u, counterY - 1, 20, { color: mint, weight: 500 });
  label(String(reefs[state.stage - 1].shells.length), counterX + 41 * u, counterY, 23, {
    weight: 900,
  });
}

function homeIcon(sprites: Sprite[], ui: UI, icon: Icons) {
  const box = ui.bounds("home");
  if (box)
    sprites.push(
      sticker(
        icon.texture,
        icon.home,
        box.x + box.width / 2,
        box.y + box.height / 2,
        box.width / 64,
      ),
    );
}

function buttons(
  sprites: Sprite[],
  ui: UI,
  icon: Icons,
  label: Label,
  view: View,
  state: Snapshot,
) {
  const { u } = metrics(view);
  for (const id of ["pause", "restart", "dash"] as const) {
    const rect = ui.bounds(id);
    if (!rect) continue;
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    const tile = icon[id];
    const base = sticker(icon.texture, tile, x, y, rect.width / tile.width);
    sprites.push(base);
    if (id !== "dash") continue;
    const power = 1 - state.player.cooldown / 1.25;
    if (power < 1) base.color = [0.49, 0.67, 0.76, 0.94];
    for (let i = 0; i < 42 * power; i++) {
      const angle = (tau * i) / 42;
      const dx = rect.width * 0.441 * Math.sin(angle),
        dy = rect.width * 0.441 * Math.cos(angle);
      const dot = sticker(icon.texture, icon.dot, x + dx, y - dy, 0.39 * u);
      if (power < 1) dot.color = gold;
      sprites.push(dot);
    }
    label(power < 1 ? "蓄力" : "冲刺", x, y + 18 * u, 15, { weight: 900, letterSpacing: 2 * u });
  }
}

function guide(sprites: Sprite[], label: Label, view: View) {
  const { width, height, portrait } = view;
  const { u, inset, compact } = metrics(view);
  const center = width / 2;
  const mobile = compact || portrait;
  const left = portrait || width < 540;
  const x = left ? inset : center;
  const y = height - (left ? 65 : compact ? 58 : 79) * u;
  const align = left ? "left" : "center";
  label("收集星贝，避开海蜇", x, y, 20, { letterSpacing: 1.7 * u, align });
  if (mobile) {
    label("轻触游动  ·  冲刺可穿过海蜇", x, y + 28 * u, 15, { align, color: mint, weight: 500 });
    return;
  }
  const keyY = y + 40 * u;
  function key(text: string, offset: number, w: number) {
    const x = center + offset * u;
    sprites.push({
      x: x - (w * u) / 2,
      y: keyY - 14 * u,
      width: w * u,
      height: 28 * u,
      radius: 6 * u,
      color: [0.03, 0.15, 0.27, 0.68],
      stroke: [0.55, 0.89, 0.97, 0.6],
      strokeWidth: 1.2 * u,
    });
    label(text, x, keyY - u, 14, { letterSpacing: u, weight: 700 });
  }
  key("W A S D", -149, 82);
  label("或拖动游动", center - 57 * u, keyY, 15, { color: mint, weight: 500 });
  key("空格", 34, 51);
  label("冲刺穿过海蜇", center + 126 * u, keyY, 15, { color: mint, weight: 500 });
}

function badge(sprites: Sprite[], art: Art, view: View, state: Snapshot) {
  const { width, height } = view;
  const { u } = metrics(view);
  const win = state.mode === "won";
  const mid = width / 2,
    y = height / 2 - 151 * u;
  const glow = sticker(art.texture, art.light, mid, y, 1.78 * u);
  glow.color = win ? [1, 0.85, 0.35, 0.6] : [0.12, 0.92, 1, 0.4];
  sprites.push(glow);
  const hero = sticker(
    art.texture,
    state.mode === "lost" ? art.blink : art.swimmer[3],
    mid - 9 * u,
    y,
    0.81 * u,
  );
  hero.rotation = state.mode === "lost" ? 0.25 : -0.21;
  sprites.push(hero);
  if (win) {
    for (const side of [-1, 1]) {
      const shell = sticker(art.texture, art.shell, mid + 94 * side * u, y + 18 * u, 0.69 * u);
      shell.rotation = side * 0.44;
      sprites.push(shell);
    }
  }
  for (let i = 0; i < 16; i++) {
    const angle = (tau * i) / 16;
    const x = mid + u * Math.sin(angle) * (102 + 24 * (i % 3));
    const top = y + u * Math.cos(angle) * 66;
    const tile = i % 3 ? art.orb : art.flare;
    sprites.push(sticker(art.texture, tile, x, top, u * (0.18 + 0.12 * (i % 4))));
  }
}

function modal(sprites: Sprite[], art: Art, label: Label, view: View, state: Snapshot, ui: UI) {
  const { width, height } = view;
  const { u } = metrics(view);
  const mid = width / 2,
    y = height / 2;
  const pause = state.mode === "paused";
  const won = state.mode === "won";
  const name = pause ? "暂停潜游" : won ? "点亮了整片海" : "需要喘口气";
  const hint = pause
    ? "按 P 或轻触下方继续"
    : won
      ? "三片海域的星贝已全部归位"
      : "试试冲刺，从海蜇中间穿过";
  sprites.push({ x: 0, y: 0, width, height, color: [0.015, 0.044, 0.17, 0.8] });
  if (height > 490 * u) badge(sprites, art, view, state);
  label(name, mid, y - 55 * u, 39, { font: serif, weight: 900, color: gold, letterSpacing: 3 * u });
  const report = `星贝 ${state.total} / ${shellCount}      ·      潜游 ${state.time.toFixed(2)} 秒`;
  label(report, mid, y - 2 * u, 18, { color: foam });
  label(hint, mid, y + 32 * u, 15, { color: mint, weight: 500 });
  const button = ui.bounds(pause ? "pause" : "restart");
  if (button) {
    sprites.push({
      ...button,
      color: [0.04, 0.56, 0.6, 0.92],
      stroke: mint,
      strokeWidth: 2 * u,
      radius: button.height / 2,
    });
    label(pause ? "继续潜游" : "再次出发", mid, button.y + button.height / 2, 20, {
      letterSpacing: u,
    });
  }
  if (pause) {
    const restart = ui.bounds("restart");
    if (restart) label("重新出发", mid, restart.y + restart.height / 2, 16, { color: mint });
  }
}

export function hud(device: GPUDevice, ui: UI, art: Art, textures: SpriteTextures, memory: Memory) {
  const icon = icons(textures);
  const atlas = new TextAtlas(device, 2048, 2, memory);
  let view: View;
  let mode: Snapshot["mode"] = "swimming";
  function resize(next: View, home: HTMLAnchorElement) {
    view = next;
    atlas.clear();
    layout(ui, view, mode);
    const bounds = ui.bounds("home");
    if (bounds)
      Object.assign(home.style, {
        left: `${bounds.x}px`,
        top: `${bounds.y}px`,
        width: `${bounds.width}px`,
        height: `${bounds.height}px`,
      });
  }
  function draw(sprites: Sprite[], state: Snapshot) {
    if (state.mode !== mode) {
      atlas.clear();
      mode = state.mode;
      layout(ui, view, mode);
      ui.focus();
    }
    const labels: Sprite[] = [];
    const label = words(atlas, labels, metrics(view).u);
    if (mode === "swimming") {
      info(sprites, art, icon, label, view, state);
      buttons(sprites, ui, icon, label, view, state);
      guide(sprites, label, view);
    } else modal(sprites, art, label, view, state, ui);
    homeIcon(sprites, ui, icon);
    sprites.push(...ui.sprites(), ...labels);
  }
  return {
    draw,
    resize,
    destroy: () => {
      atlas.destroy();
    },
  };
}
