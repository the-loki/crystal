import { component, type World } from "@crystal/core";
import type { Size } from "@crystal/resources";

export type Cell = Readonly<Size & { id: string; x: number; z: number; layer?: string }>;
export type Target = "cold" | "warm" | "active";
export interface Source {
  x: number;
  z: number;
  radius: number;
  target: Exclude<Target, "cold">;
  priority?: number;
}

export const source = component<Source>("partition.source");
export const layer = component<{ name: string; enabled: boolean }>("partition.layer");

export function cameraRelative(
  cell: Pick<Cell, "x" | "z">,
  size: number,
  eye: readonly [number, number, number],
) {
  return [cell.x * size - eye[0], -eye[1], cell.z * size - eye[2]] as const;
}

export function manifest(cells: readonly Cell[], size: number) {
  const ids = new Set<string>();
  for (const { id, x, z, layer, ram = 0, vram = 0 } of cells) {
    if (!id.trim() || ids.has(id) || (layer !== undefined && !layer.trim()))
      throw Error("Invalid or duplicate cell");
    if (
      ![x, z, ram, vram].every(Number.isSafeInteger) ||
      ram < 0 ||
      vram < 0 ||
      !Number.isFinite(size * Math.max(Math.abs(x) + 1, Math.abs(z) + 1))
    )
      throw RangeError("Invalid cell coordinates or size");
    ids.add(id);
  }
  return cells
    .map((c) => Object.freeze({ ...c }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function distance(p: Source, c: Cell, size: number) {
  const x = c.x * size,
    z = c.z * size;
  return Math.hypot(Math.max(0, x - p.x, p.x - x - size), Math.max(0, z - p.z, p.z - z - size));
}

export function sources(world: World) {
  const enabled = new Set<string>();
  world.query(layer).each((_, item) => {
    if (item.enabled) enabled.add(item.name);
  });
  const positions: Source[] = [];
  world.query(source).each((_, p) => {
    if (
      ![p.x, p.z, p.radius, p.priority ?? 0].every(Number.isFinite) ||
      p.radius < 0 ||
      (p.target !== "warm" && p.target !== "active")
    )
      throw RangeError("Invalid streaming source");
    positions.push(p);
  });
  return { enabled, positions };
}

export function plan(
  cell: Cell,
  size: number,
  margin: number,
  inputs: ReturnType<typeof sources>,
  previous: Target,
) {
  const visible = cell.layer === undefined || inputs.enabled.has(cell.layer);
  let target: Target = "cold",
    priority = -Infinity;
  if (visible)
    for (const p of inputs.positions) {
      const d = distance(p, cell, size);
      const near = d <= p.radius;
      if (!near && (previous === "cold" || d > p.radius + margin)) continue;
      const activate = p.target === "active" && (near || previous === "active");
      if (activate) target = "active";
      else if (target === "cold") target = "warm";
      priority = Math.max(priority, p.priority ?? 0);
    }
  return { visible, target, priority: target === "cold" ? 0 : priority };
}
