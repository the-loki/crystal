import { gold, random, tile } from "./mesh.ts";

type Paint = OffscreenCanvasRenderingContext2D;
type Rng = ReturnType<typeof random>;

function value(n: number) {
  const c = Math.round(n);
  return `rgb(${c},${c},${c})`;
}
function line(g: Paint, x: number, y: number, u: number, v: number, w: number, n: number) {
  g.strokeStyle = value(n);
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(u, v);
  g.stroke();
}

function leaf(g: Paint, x: number, y: number, u: number, v: number, r: number, n: number) {
  const dx = u - x,
    dy = v - y;
  const len = Math.hypot(dx, dy);
  g.save();
  g.translate(x, y);
  g.rotate(Math.atan2(dx, -dy));
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-r, -len * 0.26, -r * 0.81, -len * 0.71, 0, -len);
  g.bezierCurveTo(r * 0.84, -len * 0.62, r, -len * 0.27, 0, 0);
  g.fillStyle = value(n);
  g.fill();
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(r, -len * 0.26, r * 0.81, -len * 0.72, 0, -len);
  g.fillStyle = value(n * 0.82);
  g.fill();
  line(g, 0, 0, 0, -len * 0.91, Math.max(0.6, r * 0.035), n * 1.28);
  if (r > 12) {
    for (let sign = -1; sign <= 1; sign += 2)
      for (let i = 1; i <= 6; i++) {
        const t = i / 8,
          reach = 0.57 * r * Math.sin(t * 3.14);
        line(g, 0, -len * t, reach * sign, -len * (t + 0.141), r * 0.014, n * 1.12);
      }
  }
  g.restore();
}

function needles(g: Paint, x: number, y: number, rng: Rng, scale: number) {
  for (let i = 0; i < 15; i++) {
    const a = rng(-1.37, 1.37);
    const d = scale * rng(0.45, 1.15);
    const brightness = rng(118, 253);
    line(g, x, y, x + d * Math.sin(a), y - d * Math.cos(a), rng(0.84, 2.13), brightness);
  }
}

function branch(g: Paint, rng: Rng, k: number) {
  const pine = k === tile.pine || k === tile.cypress || k === tile.sprig;
  const conic = k === tile.cypress;
  const count = conic ? 15 : k === tile.sprig ? 7 : 11;
  const stem = rng(118, 138);
  line(g, 128, 247, stem, 47, 5, 124);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = 128 + t * (stem - 128);
    const y = 219 - t * 133;
    const side = i % 2 ? 1 : -1;
    const dx = side * (conic ? 88 * (1 - t * 0.81) : rng(49, 77) * (1 - 0.39 * t));
    const dy = rng(28, 52);
    line(g, x, y, x + dx, y - dy, 2.4, 153);
    for (let j = 0; j < 7; j++) {
      const v = (j + 1) / 7;
      const px = x + dx * v,
        py = y - dy * v;
      if (pine) {
        needles(g, px, py, rng, rng(13, 31));
      } else {
        const a = rng(-1.3, 1.3) + (j % 2 ? 0.68 : -0.68);
        const reach = rng(16, 35);
        const size = rng(0.22, 0.39) * reach;
        leaf(g, px, py, px + reach * Math.sin(a), py - reach * Math.cos(a), size, rng(136, 252));
      }
    }
  }
}

function blade(g: Paint, rng: Rng, palm: boolean) {
  line(g, 128, 251, 128, 13, 3.5, 204);
  const count = palm ? 33 : 17;
  for (const side of [-1, 1]) {
    for (let j = 0; j < count; j++) {
      const t = (j + 0.2) / count;
      const py = 231 - 196 * t;
      const end = 128 + side * Math.sin(Math.PI * t) ** 0.63 * (1.15 - t * 0.34) * rng(86, 105);
      const y = py - rng(19, 33);
      if (palm) leaf(g, 128, py, end, y, rng(3.2, 6.48), rng(138, 248));
      else {
        line(g, 128, py, end, y, 1.78, 184);
        for (let i = 0; i < 12; i++) {
          const u = i / 12;
          const x = 128 * (1 - u) + end * u;
          const v = py * (1 - u) + y * u;
          leaf(g, x, v, x + side * 8, v + (i % 2 ? 1 : -1) * rng(5.7, 10.7), 4.7, rng(160, 242));
        }
      }
    }
  }
}

function small(g: Paint, rng: Rng, k: number) {
  if (k === tile.ivy) {
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.66;
      const len = 139 + 65 * Math.cos(a);
      leaf(
        g,
        128,
        207,
        128 + len * 0.67 * Math.sin(a),
        207 - len * Math.cos(a),
        62 - 11 * Math.abs(i),
        195 + 12 * i,
      );
    }
    return;
  }
  if (k === tile.figLeaf) {
    leaf(g, 128, 246, 128, 64, 75, 105);
    for (let i = 0; i < 5; i++) {
      const a = i * gold,
        r = i === 4 ? 0 : 42;
      const x = 128 + Math.cos(a) * r,
        y = 84 + Math.sin(a) * r;
      g.beginPath();
      g.ellipse(x, y, rng(35, 53), rng(29, 45), a, 0, 2 * Math.PI);
      g.fillStyle = value(rng(176, 249));
      g.fill();
    }
    line(g, 121, 86, 139, 52, 12, 255);
    return;
  }
  if (k === tile.leaf) {
    leaf(g, 128, 244, 128, 11, 140, 215);
    return;
  }
  if (k === tile.moss || k === tile.grass) {
    for (let i = 0; i < (k === tile.moss ? 42 : 29); i++) {
      const u = rng(36, 220),
        v = rng(28, 173);
      const x = rng(84, 177);
      if (k === tile.moss) line(g, x, 244, u, v, 4, rng(118, 212));
      leaf(
        g,
        k === tile.moss ? u : x,
        k === tile.moss ? v : 242,
        u + rng(-18, 18),
        v - 21,
        k === tile.moss ? rng(3, 10) : rng(1.8, 6.7),
        rng(119, 255),
      );
    }
    return;
  }
  // Layered lavender cards carry paired spikes and basal leaves.
  for (const sign of [-1, 1]) {
    const x = 128 + sign * rng(47, 76),
      y = rng(21, 64);
    g.strokeStyle = "rgb(93,136,61)";
    g.lineWidth = 16;
    g.beginPath();
    g.moveTo(128, 249);
    g.lineTo(x, y);
    g.stroke();
    g.fillStyle = "rgb(92,149,68)";
    g.beginPath();
    g.ellipse(128 + sign * 39, 201, 16, 61, sign * 0.68, 0, Math.PI * 2);
    g.fill();
    for (let j = 0; j < 11; j++) {
      g.beginPath();
      const r = 10 + j * 0.58;
      g.ellipse(x + Math.cos(gold * j) * 8, y + 4.7 * j, r, 5.5, 0, 0, Math.PI * 2);
      const t = rng(157, 244);
      g.fillStyle = `rgb(${t},${t * 0.28},${t})`;
      g.fill();
    }
  }
}

export function paint(size: number) {
  const canvas = new OffscreenCanvas(size, size);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw Error("Cannot create plant texture");
  g.scale(size / 1024, size / 1024);
  g.lineCap = "round";
  for (const k of Object.values(tile)) {
    const rng = random(8713 + k * 1357);
    g.save();
    g.translate((k % 4) * 256, Math.floor(k / 4) * 256);
    g.beginPath();
    g.rect(0, 0, 256, 256);
    g.clip();
    if (k === tile.wood || k === tile.solid) {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, 256, 256);
    } else if (k === tile.fern || k === tile.palm) blade(g, rng, k === tile.palm);
    else {
      g.beginPath();
      g.rect(10, 10, 236, 236);
      g.clip();
      if (
        k === tile.pine ||
        k === tile.cypress ||
        k === tile.fig ||
        k === tile.shrub ||
        k === tile.sprig ||
        k === tile.cluster
      )
        branch(g, rng, k);
      else small(g, rng, k);
    }
    g.restore();
  }
  const pixels = g.getImageData(0, 0, size, size);
  canvas.width = 1;
  return new Uint8Array(pixels.data.buffer);
}
