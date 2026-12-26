import type { Batch, Instance } from "@crystal/renderer";

export type ShadowBatch = Batch & { instances: Instance[]; revision: number };

// Immutable transforms share a motion ID for their entire lifetime.
// Only fill freed slots or move survivors when shrinking a batch.
// Writing a different matrix dirties both its new and old VSM footprint.
export function reconcile(batch: ShadowBatch, desired: Map<number, Instance>) {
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
