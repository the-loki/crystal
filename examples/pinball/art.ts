import { SpriteTextures } from "@crystal/2d";
import type { Memory } from "@crystal/engine";
export type Ink = OffscreenCanvasRenderingContext2D;
export const serif = '"Noto Serif CJK JP","Yu Mincho","Songti SC","SimSun",serif';
export const sans = '"Noto Sans CJK SC","Microsoft YaHei",sans-serif';
export const navy = "#102338",
  deep = "#0b1b2e",
  teal = "#006467",
  jade = "#16a099",
  gold = "#efb651",
  ivory = "#fff2cc",
  red = "#d93324",
  wine = "#891a24";
export const tau = Math.PI * 2;

export function assets(device: GPUDevice, format: GPUTextureFormat, memory: Memory) {
  const owned: { destroy(): void }[] = [];
  function own<T extends { destroy(): void }>(item: T) {
    owned.push(item);
    return item;
  }
  const textures = own(new SpriteTextures(device, memory));
  return {
    device,
    format,
    memory,
    textures,
    own,
    destroy() {
      while (owned.length) owned.pop()?.destroy();
    },
  };
}
export type Assets = ReturnType<typeof assets>;

export function illustration(
  textures: SpriteTextures,
  label: string,
  width: number,
  height: number,
  draw: (c: Ink) => void,
  scale = 1,
  srgb = false,
) {
  return textures.paint(
    label,
    Math.round(width * scale),
    Math.round(height * scale),
    (ctx) => {
      ctx.scale(scale, scale);
      draw(ctx);
    },
    srgb ? "rgba8unorm-srgb" : "rgba8unorm",
  );
}

export function at(
  c: Ink,
  x: number,
  y: number,
  scale: number,
  angle: number,
  draw: (c: Ink) => void,
) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);
  draw(c);
  c.restore();
}

export function path(c: Ink, d: string, fill: string, stroke = "", width = 2) {
  const p = new Path2D(d);
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(p);
  }
}

export function dot(c: Ink, x: number, y: number, r: number, fill: string, stroke = "", width = 2) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

export function text(
  c: Ink,
  value: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  font = serif,
  spacing = 0,
) {
  c.font = `900 ${size}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = fill;
  c.letterSpacing = `${spacing}px`;
  c.fillText(value, x + spacing * 0.5, y);
  c.letterSpacing = "0px";
}

export function glow(c: Ink, x: number, y: number, r: number, color: string) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, `${color.substring(0, 7)}00`);
  c.fillStyle = light;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

export function blossom(c: Ink, color = ivory) {
  for (let i = 0; i < 5; i++) {
    c.rotate(tau / 5);
    path(c, "M0 2 C-10 -6 -13 -18 -3 -23 L0 -19 L3 -23 C13 -18 10 -6 0 2", color);
  }
  dot(c, 0, 0, 5, gold);
  for (let i = 0; i < 5; i++) {
    c.rotate(tau / 5);
    dot(c, 0, -8, 1.4, red);
  }
}

export function star(c: Ink) {
  path(c, "M0 -12 Q1 -1 9 0 Q1 1 0 12 Q-1 1 -9 0 Q-1 -1 0 -12", gold);
}

export function cloud(c: Ink) {
  path(
    c,
    "M-90 0 H70 A5 5 0 0 1 70 10 H33 A6 6 0 0 0 33 22 H99 A4 4 0 0 1 99 30 H-11 A4 4 0 0 1 -11 22 H-5 A6 6 0 0 0 -5 10 H-90 A5 5 0 0 1 -90 0",
    gold,
  );
}

export function scallops(c: Ink, w: number, h: number, r: number, back: string, edge: string) {
  c.lineWidth = r * 0.037;
  for (let row = 0; row < (h / r) * 2 + 2; row++) {
    for (let j = -1; j < w / r / 2 + 1; j++) {
      const x = (j * 2 + (row % 2)) * r,
        y = (row + 2) * r * 0.5;
      dot(c, x, y, r, back);
      c.strokeStyle = edge;
      for (const frac of [0.15, 0.35, 0.55, 0.75, 0.95]) {
        c.beginPath();
        c.arc(x, y, r * frac, Math.PI, tau);
        c.stroke();
      }
    }
  }
}
