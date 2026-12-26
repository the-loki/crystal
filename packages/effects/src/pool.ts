import { type Optional, randomStream } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";

export type Vector = readonly [number, number, number];
export interface ParticleSpec {
  origin: Vector;
  velocity?: Vector;
  spread?: Vector;
  area?: Vector;
  gravity?: Vector;
  color?: Vector;
  opacity?: number;
  size?: number;
  endSize?: number;
  life: number;
}

export interface Burst extends ParticleSpec {
  count: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: Vector;
  life: number;
  age: number;
  color: Vector;
  startSize: number;
  endSize: number;
  opacity: number;
}

const zero: Vector = [0, 0, 0];
const white: Vector = [1, 1, 1];

function check(spec: ParticleSpec, count: number) {
  if (!Number.isSafeInteger(count) || count < 0) throw RangeError("Invalid particle count");
  const size = spec.size ?? 1;
  const end = spec.endSize ?? 0;
  const opacity = spec.opacity ?? 1;
  if (
    ![spec.life, size, end, opacity].every(Number.isFinite) ||
    spec.life <= 0 ||
    size < 0 ||
    end < 0 ||
    opacity < 0 ||
    opacity > 1
  )
    throw RangeError("Invalid particle lifetime, size or opacity");
  for (const v of [spec.origin, spec.velocity, spec.gravity, spec.area, spec.spread, spec.color]) {
    if (v && (v.length !== 3 || !v.every(Number.isFinite)))
      throw RangeError("Invalid particle vector");
  }
}

// Packed doubles keep the same integration precision as scalar JavaScript numbers.
const position = 0,
  velocityAt = 3,
  gravityAt = 6,
  colorAt = 9,
  life = 12,
  age = 13,
  startSize = 14,
  endSize = 15,
  opacity = 16;
const stride = 17;

export class ParticlePool {
  readonly capacity: number;
  #rows: Float64Array;
  #allocation: Optional<Reservation>;
  #count = 0;
  #dropped = 0;
  #random: () => number;

  constructor(capacity = 2048, seed = 1, memory?: Memory) {
    const bytes = capacity * stride * Float64Array.BYTES_PER_ELEMENT;
    if (!Number.isSafeInteger(capacity) || capacity < 1 || !Number.isSafeInteger(bytes))
      throw RangeError("Invalid particle capacity");
    this.capacity = capacity;
    this.#random = randomStream(seed);
    this.#allocation = memory?.reserve("Particle pool", { ram: bytes });
    try {
      this.#rows = new Float64Array(capacity * stride);
    } catch (error) {
      this.#allocation?.release();
      throw error;
    }
  }

  #active() {
    if (!this.#rows.length) throw Error("Particle pool is destroyed");
  }

  #sample(start: number, range: number) {
    return start + range * (2 * this.#random() - 1);
  }

  emit(spec: ParticleSpec, count: number) {
    this.#active();
    check(spec, count);
    const { origin, velocity = zero, area = zero, spread = zero } = spec;
    const total = Math.min(count, this.capacity - this.#count);
    this.#dropped += count - total;
    const rows = this.#rows;
    for (let i = 0; i < total; i++) {
      const offset = this.#count++ * stride;
      for (let j = 0; j < 3; j++) rows[offset + position + j] = this.#sample(origin[j], area[j]);
      for (let j = 0; j < 3; j++)
        rows[offset + velocityAt + j] = this.#sample(velocity[j], spread[j]);
      rows.set(spec.gravity ?? zero, offset + gravityAt);
      rows.set(spec.color ?? white, offset + colorAt);
      rows[offset + life] = spec.life;
      rows[offset + age] = 0;
      rows[offset + startSize] = spec.size ?? 1;
      rows[offset + endSize] = spec.endSize ?? 0;
      rows[offset + opacity] = spec.opacity ?? 1;
    }
  }

  update(dt: number) {
    this.#active();
    if (!Number.isFinite(dt) || dt < 0) throw RangeError("Invalid particle timestep");
    const rows = this.#rows;
    for (let offset = (this.#count - 1) * stride; offset >= 0; offset -= stride) {
      rows[offset + age] += dt;
      if (rows[offset + age] + 1e-9 >= rows[offset + life]) {
        const last = --this.#count * stride;
        if (offset !== last) rows.copyWithin(offset, last, last + stride);
        continue;
      }
      for (let j = 0; j < 3; j++) {
        const v = offset + velocityAt + j,
          g = rows[offset + gravityAt + j];
        rows[offset + position + j] += dt * (rows[v] + 0.5 * g * dt);
        rows[v] += g * dt;
      }
    }
  }

  each(visit: (p: Readonly<Particle>) => void) {
    this.#active();
    const d = this.#rows;
    for (let off = 0; off < this.#count * stride; off += stride) {
      const v = off + velocityAt,
        g = off + gravityAt,
        c = off + colorAt;
      visit({
        x: d[off],
        y: d[off + 1],
        z: d[off + 2],
        vx: d[v],
        vy: d[v + 1],
        vz: d[v + 2],
        gravity: [d[g], d[g + 1], d[g + 2]],
        color: [d[c], d[c + 1], d[c + 2]],
        life: d[off + life],
        age: d[off + age],
        startSize: d[off + startSize],
        endSize: d[off + endSize],
        opacity: d[off + opacity],
      });
    }
  }

  writeInstances(target: Float32Array) {
    this.#active();
    if (target.length < this.#count * 8) throw RangeError("Too many particles for this renderer");
    const d = this.#rows;
    let i = 0;
    for (let off = 0; off < this.#count * stride; off += stride) {
      const t = d[off + age] / d[off + life];
      const start = d[off + startSize];
      target[i++] = d[off];
      target[i++] = d[off + 1];
      target[i++] = d[off + 2];
      target[i++] = start + (d[off + endSize] - start) * t;
      target[i++] = d[off + colorAt];
      target[i++] = d[off + colorAt + 1];
      target[i++] = d[off + colorAt + 2];
      target[i++] = d[off + opacity] * (1 - t * t);
    }
    return i;
  }

  inspect() {
    return { capacity: this.capacity, alive: this.#count, dropped: this.#dropped };
  }

  destroy() {
    this.#allocation?.release();
    this.#count = 0;
    this.#rows = new Float64Array(0);
  }
}
