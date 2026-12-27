import type { Optional } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";
import type { DrawBatch } from "./draw/batch.ts";
import type { Frame, Instance, Mesh } from "./types.ts";

// The first 64 floats are also consumed by the unchanged camera culling shader.
export function project(frame: Frame, uniforms: Float32Array): Frame {
  if (frame.msaa) throw RangeError("Motion vectors require single sampling");
  const jitter = frame.jitter ?? [0, 0];
  if (
    jitter.length !== 2 ||
    ![jitter[0], jitter[1]].every((x) => Number.isFinite(x) && Math.abs(x) <= 0.5)
  )
    throw RangeError("Expected a projection jitter within half a render pixel");
  if (uniforms[27] <= 0) throw RangeError("Temporal pre-exposure must be positive");
  uniforms.set([frame.width, frame.height, ...jitter], 80);
  const viewProjection = uniforms.subarray(0, 16);
  for (let i = 0; i < 16; i += 4) {
    const w = viewProjection[i + 3];
    viewProjection[i] += (w * 2 * jitter[0]) / frame.width;
    viewProjection[i + 1] -= (w * 2 * jitter[1]) / frame.height;
  }
  if (!viewProjection.every(Number.isFinite)) throw RangeError("Invalid jittered projection");
  return { ...frame, msaa: false, camera: { ...frame.camera, viewProjection } };
}

class Indices {
  revision: Optional<number>;
  private readonly ids = new Map<number | string, number>();
  private readonly objects = new WeakMap<Instance, number>();

  add(item: Instance, offset: number) {
    const id = item.motionId;
    if (id === undefined) {
      this.objects.set(item, offset);
      return;
    }
    if (typeof id !== "string" && !Number.isSafeInteger(id))
      throw RangeError("Expected a string or safe integer motion ID");
    if (this.ids.has(id)) throw Error("Duplicate motion ID for the same mesh");
    this.ids.set(id, offset);
  }

  find(item: Instance) {
    return item.motionId === undefined ? this.objects.get(item) : this.ids.get(item.motionId);
  }
}

export class Snapshot {
  reset = true;
  jitter: readonly [number, number] = [0, 0];
  preExposure = 1;
  private width = 0;
  private height = 0;
  private readonly reservation: Optional<Reservation>;
  private readonly indices = new WeakMap<Mesh, Indices>();
  private readonly matrices: Float32Array<ArrayBuffer>;
  private readonly stationary: DrawBatch[] = [];

  static next(batches: readonly DrawBatch[], previous: Optional<Snapshot>, memory?: Memory) {
    const count = batches.reduce((sum, b) => sum + b.count, 1);
    if (previous?.matrices.length === count * 16 + 4 && batches.every((b) => b.historyMatches))
      return previous;
    return new Snapshot(count, memory);
  }

  private constructor(count: number, memory?: Memory) {
    this.reservation = memory?.reserve("Motion history", { ram: count * 64 + 16 });
    try {
      this.matrices = new Float32Array(count * 16 + 4);
    } catch (error) {
      this.destroy();
      throw error;
    }
  }

  capture(
    queue: GPUQueue,
    uniforms: Float32Array,
    frame: Frame,
    batches: readonly DrawBatch[],
    previous: Optional<Snapshot>,
  ) {
    this.reset =
      Boolean(frame.resetHistory) ||
      previous?.width !== frame.width ||
      previous.height !== frame.height;
    const prior = this.reset ? undefined : previous;
    if (prior) {
      uniforms.set(prior.matrices.subarray(0, 16), 64);
      uniforms.set(prior.matrices.subarray(-4), 84);
    } else {
      uniforms.fill(0, 64, 80);
      uniforms.fill(0, 84, 88);
    }
    if (previous === this) return 0;
    let offset = 16;
    let uploaded = 0;
    for (const batch of batches) {
      const { instances } = frame.batches[batch.index];
      uploaded += this.upload(queue, batch, instances, offset, prior);
      offset += instances.length * 16;
    }
    return uploaded;
  }

  private upload(
    queue: GPUQueue,
    batch: DrawBatch,
    items: readonly Instance[],
    start: number,
    prior: Optional<Snapshot>,
  ) {
    if (!batch.previous) throw Error("Missing previous transform buffer");
    const old = prior?.indices.get(batch.mesh);
    let rows = this.indices.get(batch.mesh);
    if (!rows) {
      rows = new Indices();
      rows.revision = batch.mesh.revision;
      this.indices.set(batch.mesh, rows);
    }
    // Reuse the next snapshot as upload scratch. writeBuffer copies the data immediately.
    let stationary = true;
    for (const [index, item] of items.entries()) {
      const offset = start + index * 16;
      rows.add(item, offset);
      if (!prior || batch.historyMatches) {
        this.matrices.set(item.model, offset);
        continue;
      }
      const source = old?.revision === batch.mesh.revision ? old?.find(item) : undefined;
      if (source === undefined) {
        // A zero matrix projects to w = 0 and has no valid correspondence.
        stationary = false;
        continue;
      }
      for (let j = 0; j < 16; j++) {
        const value = prior.matrices[source + j];
        this.matrices[offset + j] = value;
        if (value !== item.model[j]) stationary = false;
      }
    }
    if (batch.historyMatches) return 0;
    const bytes = items.length * 64;
    queue.writeBuffer(batch.previous, 0, this.matrices.buffer, start * 4, bytes);
    if (stationary) this.stationary.push(batch);
    else for (const [i, item] of items.entries()) this.matrices.set(item.model, start + i * 16);
    return bytes;
  }

  commit(frame: Frame) {
    this.width = frame.width;
    this.height = frame.height;
    this.jitter = frame.jitter ? [...frame.jitter] : [0, 0];
    this.preExposure = frame.environment?.exposure ?? 1;
    this.matrices.set(frame.camera.viewProjection);
    this.matrices.set(
      [...frame.camera.position, frame.camera.eyeDepth ?? 0],
      this.matrices.length - 4,
    );
    for (const batch of this.stationary) batch.historyMatches = true;
    this.stationary.length = 0;
  }

  destroy() {
    this.reservation?.release();
  }
}
