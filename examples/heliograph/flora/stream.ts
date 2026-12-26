import { transform } from "@crystal/geometry";
import type { Instance, Vec3 } from "@crystal/renderer";
import { BudgetError, type Memory, type Reservation } from "@crystal/resources";
import {
  type AllowsPlant,
  type HeightAt,
  type Kind,
  type Plant,
  plots,
  ramp,
  widths,
} from "./habitat.ts";
import type { Level } from "./shape.ts";

export const species: Kind[] = ["palm", "acacia", "juniper", "brush", "reed", "grass", "agave"];
const band: Record<Kind, readonly [number, number, number, number]> = {
  palm: [3.1, 9.2, 23, 128],
  acacia: [4.11, 12, 29, 164],
  juniper: [4.83, 13, 34, 170],
  brush: [12, 36, 81, 186],
  reed: [7, 16, 32, 88],
  grass: [13, 37, 68, 132],
  agave: [13, 34, 81, 142],
};
const reach = [1830, 292];
const flex: Record<Kind, number> = {
  palm: 0.012,
  acacia: 0.009,
  juniper: 0.009,
  brush: 0.039,
  reed: 0.088,
  grass: 0.167,
  agave: 0.013,
};

export function varied(kind: Kind) {
  return kind === "palm" || kind === "juniper" || kind === "acacia" || kind === "agave";
}

export interface Root {
  style: string;
  stock: Plant;
  draw: Instance;
  rest: Float32Array;
  row: Level;
  amplitude: number;
  phase: number;
  shade?: Instance;
}
export interface Cell {
  roots: Root[];
  lease?: Reservation;
}

function root(stock: Plant) {
  const { id, x, y, z, size, yaw, tint, moisture, kind } = stock;
  const pale = 1 - 0.34 * moisture;
  const s = 0.79 + 0.43 * tint;
  const gold = kind === "grass" || kind === "brush";
  const color: Vec3 = gold
    ? [s * pale, s * (0.88 + 0.26 * moisture), s * (0.84 + 0.21 * tint)]
    : [s * (1.11 - 0.18 * moisture), s, s * (0.73 + 0.43 * tint)];
  const wide = kind === "acacia" || kind === "juniper";
  const span = wide ? 0.879 + 0.39 * tint : 1;
  const rest = transform(
    [x, y, z],
    [0, yaw, 0],
    [size * span * (0.8 + tint * 0.27), size, size * span * (1.08 - 0.28 * tint)],
  );
  if (wide || kind === "palm") {
    rest[4] = size * (0.37 * (tint - 0.43));
    rest[6] = size * 0.116 * Math.sin(1.77 * yaw);
  }
  const draw: Instance = { motionId: id, model: rest.slice(), tint: color };
  const style = varied(kind) && tint < (kind === "agave" ? 0.21 : 0.419) ? `${kind}2` : kind;
  return {
    stock,
    draw,
    rest,
    style,
    row: 3 as Level,
    amplitude: 0,
    phase: x * 0.147 - z * 0.087 + tint * 1.7,
  };
}

export function shade(root: Root, heightAt: HeightAt) {
  if (root.shade) return root.shade;
  const { kind, id, x, y, z, size } = root.stock;
  const r = size * (kind === "palm" ? 0.167 : size > 3.5 ? 0.38 : 0.94);
  const model = transform([x, y + 0.019 + 0.008 * r, z], [0, 0, 0], [r, 1, r]);
  model[1] = (heightAt(x + r, z) - heightAt(x - r, z)) * 0.5;
  model[9] = (heightAt(x, z + r) - heightAt(x, z - r)) * 0.5;
  root.shade = { model, motionId: 2 ** 32 + id };
  return root.shade;
}

export function classify(root: Root, eye: Vec3) {
  const { x, y, z, size, kind, tint } = root.stock;
  const dx = x - eye[0],
    dy = y + size * 0.54 - eye[1],
    dz = z - eye[2];
  const distance = dx * dx + dy * dy + dz * dz;
  const [a, b, c, end] = band[kind];
  const unit = (0.86 + 0.23 * tint) * size;
  const dispersal = 0.43 + 0.57 * (1 - tint * tint);
  const last = Math.min(size > 3.5 ? reach[0] : reach[1], end * unit * dispersal);
  if (distance >= last * last) return false;
  const d = Math.sqrt(distance);
  const level = d / unit;
  root.row = level < a ? 0 : level < b ? 1 : level < c ? 2 : 3;
  const scale = 1 - ramp(d, last * 0.76, last) * 0.981;
  const m = root.draw.model,
    r = root.rest;
  m[0] = r[0] * scale;
  m[2] = r[2] * scale;
  m[8] = r[8] * scale;
  m[10] = r[10] * scale;
  m[5] = r[5] * scale;
  m[4] = r[4] * scale;
  m[6] = r[6] * scale;
  root.amplitude = flex[kind] * size * (1 - ramp(level, b * 0.68, c * 0.99));
  return true;
}

export function bend({ draw, rest, amplitude, phase }: Root, time: number) {
  const gust = Math.sin(phase + time * 1.81) + Math.sin(phase * 0.46 - time * 3.15) * 0.48;
  draw.model[4] = rest[4] + amplitude * (0.47 + 0.53 * gust);
  draw.model[6] = rest[6] + amplitude * (0.17 + 0.25 * gust + 0.19 * Math.sin(time * 2.62 + phase));
}

// Account for the rest pose, the wind-deformed model and the optional
// contact matrix before exposing any plant in the tile.
const cost = 3 * 16 * Float32Array.BYTES_PER_ELEMENT;
export function stream(heightAt: HeightAt, allows: AllowsPlant, memory?: Memory) {
  const cells = new Map<number, Cell>();
  const stats = { ram: 0, blocked: 0 };
  const live = new Set<number>();
  const grid = ([x, y, z]: Vec3, layer: 0 | 1) => {
    const width = widths[layer],
      radius = reach[layer];
    if (y > 2160 + radius + 45) return;
    const cx = Math.floor(x / width),
      cz = Math.floor(z / width),
      n = Math.ceil(radius / width) + 1;
    for (let i = cx - n; i <= cx + n; i++) {
      for (let j = cz - n; j <= cz + n; j++) {
        if (Math.abs(i) > 512 || Math.abs(j) > 512) continue;
        const dx = (i + 0.5) * width - x,
          dz = (j + 0.5) * width - z;
        if (dx * dx + dz * dz > (radius + width * 1.29) ** 2) continue;
        live.add(2 * ((i + 512) * 1024 + j + 512) + layer);
      }
    }
  };
  function release(key: number, cell: Cell) {
    cell.lease?.release();
    stats.ram -= cost * cell.roots.length;
    cells.delete(key);
  }
  function load(key: number) {
    const i = (key >> 11) - 512,
      j = ((key >> 1) & 1023) - 512;
    const items = plots(heightAt, allows, key & 1 ? 1 : 0, i, j);
    const cell: Cell = { roots: [] };
    if (items.length) {
      const ram = cost * items.length;
      try {
        if (memory) cell.lease = memory.reserve("Basin plant transforms", { ram });
        cell.roots = items.map(root);
        stats.ram += ram;
      } catch (error) {
        cell.lease?.release();
        if (!(error instanceof BudgetError)) throw error;
        stats.blocked++;
        return;
      }
    }
    cells.set(key, cell);
  }
  function update(eye: Vec3) {
    live.clear();
    grid(eye, 0);
    grid(eye, 1);
    stats.blocked = 0;
    for (const [key, cell] of cells) if (!live.has(key)) release(key, cell);
    for (const key of live) if (!cells.has(key)) load(key);
  }
  function destroy() {
    for (const [key, cell] of cells) release(key, cell);
    live.clear();
  }
  return { cells, stats, update, destroy };
}
