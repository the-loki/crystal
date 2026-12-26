import type { Batch, Instance, Vec3 } from "@crystal/renderer";
import type { Cell } from "./stream.ts";

export type ShadowBatch = Batch & { instances: Instance[]; revision: number };

function reconcile(batch: ShadowBatch, desired: Map<number, Instance>) {
  const row = batch.instances;
  const keep = desired.size;
  let changed = keep !== row.length;
  const holes: number[] = [];
  for (let i = 0; i < keep; i++) {
    const id = row[i]?.motionId;
    if (typeof id !== "number" || !desired.delete(id)) holes.push(i);
  }
  let cursor = 0;
  for (const entry of desired.values()) {
    row[holes[cursor++]] = entry;
    changed = true;
  }
  row.length = keep;
  desired.clear();
  if (changed) batch.revision++;
}

// Casters do not follow camera LOD or wind. Keep surviving indices, since
// a moved transform dirties both the old and the new virtual shadow pages.
export function shadowWindow(cells: Map<number, Cell>, draws: Map<string, ShadowBatch>) {
  const center = [Infinity, Infinity, Infinity];
  const entries = new Map<string, Map<number, Instance>>();
  for (const kind of draws.keys()) entries.set(kind, new Map());
  let count = 0;
  return (eye: Vec3, force = false) => {
    if (!force && Math.hypot(center[0] - eye[0], center[1] - eye[1], center[2] - eye[2]) < 56)
      return count;
    center[0] = eye[0];
    center[1] = eye[1];
    center[2] = eye[2];
    count = 0;
    for (const cell of cells.values())
      for (const plant of cell.roots) {
        const { x, y, z, size, id } = plant.stock;
        if (size < 0.94) continue;
        const dx = x - eye[0],
          dy = y - eye[1],
          dz = z - eye[2];
        const range = size > 3.5 ? 537 : 97;
        if (dx * dx + dy * dy + dz * dz >= range * range) continue;
        // The low shrubs share one six-triangle caster. Their real leaves
        // still draw at full resolution and keep independent contact shadows.
        const style = size > 3.5 ? plant.style : "brush";
        entries.get(style)?.set(-id - 1, { model: plant.rest, motionId: -id - 1 });
        count++;
      }
    for (const [kind, batch] of draws) {
      const row = entries.get(kind);
      if (row) reconcile(batch, row);
    }
    return count;
  };
}
