import type { Rect } from "@crystal/2d";

export type Pen = OffscreenCanvasRenderingContext2D;
export type Ink = string | CanvasGradient;
export type Dice = () => number;
export const tau = Math.PI * 2;
type Stops = readonly (string | readonly [number, string])[];

export function board(width: number, height: number) {
  const ctx = new OffscreenCanvas(width, height).getContext("2d");
  if (!ctx) throw Error("Cannot create texture painter");
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  return ctx;
}

export function upload(device: GPUDevice, c: Pen, label: string) {
  const size = [c.canvas.width, c.canvas.height];
  const texture = device.createTexture({
    label,
    size,
    format: "rgba8unorm",
    usage:
      GPUTextureUsage.COPY_DST |
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.RENDER_ATTACHMENT,
  });
  device.queue.copyExternalImageToTexture({ source: c.canvas }, { texture }, size);
  return texture;
}

function tint(gradient: CanvasGradient, stops: Stops) {
  stops.forEach((stop, i) => {
    if (typeof stop === "string") gradient.addColorStop(i / (stops.length - 1), stop);
    else gradient.addColorStop(stop[0], stop[1]);
  });
  return gradient;
}

export function wash(c: Pen, x: number, y: number, a: number, b: number, stops: Stops) {
  return tint(c.createLinearGradient(x, y, a, b), stops);
}

export function halo(c: Pen, x: number, y: number, r: number, stops: Stops) {
  return tint(c.createRadialGradient(x, y, 0, x, y, r), stops);
}

export function path(c: Pen, d: string, fill: Ink, stroke?: Ink, width = 1) {
  const shape = new Path2D(d);
  c.fillStyle = fill;
  c.fill(shape);
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(shape);
  }
}

export function line(c: Pen, d: string, stroke: Ink, width = 1) {
  c.strokeStyle = stroke;
  c.lineWidth = width;
  c.stroke(new Path2D(d));
}

export function oval(
  c: Pen,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: Ink,
  rotation = 0,
  stroke?: Ink,
  width = 1,
) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rotation, 0, tau);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

export function glow(c: Pen, x: number, y: number, r: number, color: string) {
  oval(c, x, y, r, r, halo(c, x, y, r, [color, `${color.slice(0, 7)}00`]));
}

export function star(c: Pen, x: number, y: number, w: number, h: number, color: Ink) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  path(c, "M0 -1 Q.14 -.09 1 0 Q.14 .09 0 1 Q-.14 .09 -1 0 Q-.14 -.09 0 -1", color);
  c.restore();
}

export interface Tile {
  source: Rect;
  width: number;
  height: number;
}

export function sheet(size = 2048) {
  const c = board(size, size);
  let x = 0,
    y = 0,
    row = 0;
  function tile(width: number, height: number, paint: (c: Pen) => void, density = 1.6): Tile {
    const w = Math.ceil(width * density),
      h = Math.ceil(height * density);
    if (x + w > size) {
      x = 0;
      y += row + 2;
      row = 0;
    }
    if (y + h > size) throw Error("Texture sheet exceeded its bounds");
    const source = { x, y, width: w, height: h };
    c.save();
    c.translate(x, y);
    c.scale(w / width, h / height);
    c.beginPath();
    c.rect(0, 0, width, height);
    c.clip();
    paint(c);
    c.restore();
    x += w + 2;
    row = Math.max(row, h);
    return { width, height, source };
  }
  return { tile, finish: (device: GPUDevice) => upload(device, c, "Tidelight atlas") };
}
