import type { Optional } from "@crystal/core";
import type { Batch, Material, Mesh, ShadowFrame } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";

interface Mask {
  material: WeakRef<Material>;
  albedo: Optional<WeakRef<GPUTextureView>>;
  revision: number;
}

function mask(batch: Batch): Optional<Mask> {
  if (!batch.pbr?.masked) return;
  return {
    material: new WeakRef(batch.pbr),
    albedo: batch.albedoMap ? new WeakRef(batch.albedoMap) : undefined,
    revision: batch.pbr.maskRevision,
  };
}

function sameMask(previous: Optional<Mask>, batch: Batch) {
  if (!batch.pbr?.masked) return !previous;
  if (previous?.material.deref() !== batch.pbr || previous.revision !== batch.pbr.maskRevision)
    return false;
  return batch.albedoMap ? previous.albedo?.deref() === batch.albedoMap : !previous.albedo;
}

interface Snapshot {
  mask: Optional<Mask>;
  mesh: WeakRef<Mesh>;
  meshRevision: Optional<number>;
  bounds: readonly number[];
  transforms: Float32Array;
  ticket: Optional<Reservation>;
  batch: WeakRef<Batch>;
  revision: Optional<number>;
}

type Dirty = (bounds: readonly number[], model: Float32Array, offset: number) => void;

function snapshot(batch: Batch, frame: ShadowFrame, memory?: Memory): Snapshot {
  const length = batch.instances.length * 16;
  const ticket = memory?.reserve("Shadow caster history", {
    ram: length * Float32Array.BYTES_PER_ELEMENT,
  });
  try {
    return {
      mesh: new WeakRef(batch.mesh),
      meshRevision: batch.mesh.revision,
      mask: mask(batch),
      bounds: frame.bounds(batch.mesh),
      transforms: new Float32Array(length),
      ticket,
      batch: new WeakRef(batch),
      revision: undefined,
    };
  } catch (error) {
    ticket?.release();
    throw error;
  }
}

function unchanged(old: Float32Array, offset: number, model: Float32Array) {
  for (let i = 0; i < 16; i++) if (old[offset + i] !== model[i]) return false;
  return true;
}

function remove(old: Snapshot, dirty: Dirty, from = 0) {
  for (let i = from; i < old.transforms.length; i += 16) dirty(old.bounds, old.transforms, i);
  old.ticket?.release();
}

// A streamed partition can enter anywhere in the array. Match stable identities first,
// then compare newly built batches with the remaining snapshots in submission order.
function reorder(history: Optional<Snapshot>[], batches: readonly Batch[]) {
  const slots = new Map<Batch, number>();
  let count = 0;
  for (const batch of batches) if (batch.instances.length) slots.set(batch, count++);
  const matched = new Map<number, Snapshot>();
  const others: Snapshot[] = [];
  for (const old of history) {
    if (!old) continue;
    const batch = old.batch.deref();
    const slot = batch && slots.get(batch);
    if (slot === undefined || matched.has(slot)) others.push(old);
    else matched.set(slot, old);
  }
  let next = 0;
  const end = Math.max(count, history.length);
  for (let i = 0; i < end; i++) history[i] = matched.get(i) ?? others[next++];
}

export class Casters {
  readonly #history: Optional<Snapshot>[] = [];
  readonly #memory: Optional<Memory>;

  constructor(memory?: Memory) {
    this.#memory = memory;
  }

  update(frame: ShadowFrame, dirty: Dirty, changed: (batch: Batch) => void) {
    let index = 0;
    let matched = false;
    for (const batch of frame.batches) {
      if (!batch.instances.length) continue;
      if (
        !matched &&
        index < this.#history.length &&
        this.#history[index]?.batch.deref() !== batch
      ) {
        reorder(this.#history, frame.batches);
        matched = true;
      }
      if (this.#update(index++, batch, frame, dirty)) changed(batch);
    }
    while (this.#history.length > index) {
      const old = this.#history.pop();
      if (old) remove(old, dirty);
    }
  }

  #update(index: number, batch: Batch, frame: ShadowFrame, dirty: Dirty) {
    const last = this.#history[index];
    const match = last?.mesh.deref() === batch.mesh;
    const deformed = match && last.meshRevision !== batch.mesh.revision;
    const maskChanged = !sameMask(last?.mask, batch);
    const count = batch.instances.length;
    const reuse = match && last.transforms.length === count * 16;
    if (
      reuse &&
      !maskChanged &&
      !deformed &&
      batch.revision !== undefined &&
      batch.revision === last.revision &&
      batch === last.batch.deref()
    )
      return false;
    let changed = !reuse || deformed || last.batch.deref() !== batch;
    const oldBounds = last?.bounds;
    const next = reuse ? last : snapshot(batch, frame, this.#memory);
    this.#history[index] = next;
    if (reuse && deformed) {
      next.meshRevision = batch.mesh.revision;
      next.bounds = frame.bounds(batch.mesh);
    }
    if (reuse && maskChanged) next.mask = mask(batch);
    for (let i = 0; i < count; i++) {
      const offset = 16 * i;
      const current = batch.instances[i].model;
      if (
        !match ||
        deformed ||
        offset >= last.transforms.length ||
        !unchanged(last.transforms, offset, current)
      ) {
        if (match && oldBounds && offset < last.transforms.length)
          dirty(oldBounds, last.transforms, offset);
        dirty(next.bounds, current, 0);
        changed = true;
      } else {
        if (maskChanged) dirty(next.bounds, current, 0);
        if (reuse) continue;
      }
      next.transforms.set(current, offset);
    }
    if (last && !reuse) remove(last, dirty, match ? count * 16 : 0);
    if (next.batch.deref() !== batch) next.batch = new WeakRef(batch);
    next.revision = batch.revision;
    return changed;
  }

  bytes() {
    let bytes = 0;
    for (const item of this.#history) bytes += item?.transforms.byteLength ?? 0;
    return bytes;
  }

  destroy() {
    for (const item of this.#history) item?.ticket?.release();
    this.#history.length = 0;
  }
}
