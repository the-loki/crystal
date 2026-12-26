import { randomStream } from "@crystal/core";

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

export class ParticlePool {
  readonly capacity: number;
  #rows: Particle[] = [];
  #count = 0;
  #dropped = 0;
  #random: () => number;

  constructor(capacity = 2048, seed = 1) {
    if (!Number.isSafeInteger(capacity) || capacity < 1)
      throw RangeError("Invalid particle capacity");
    this.capacity = capacity;
    this.#random = randomStream(seed);
  }

  #sample(start: number, range: number) {
    return start + range * (2 * this.#random() - 1);
  }

  emit(spec: ParticleSpec, count: number) {
    check(spec, count);
    const { origin, velocity = zero, area = zero, spread = zero } = spec;
    const total = Math.min(count, this.capacity - this.#count);
    this.#dropped += count - total;
    for (let i = 0; i < total; i++) {
      const p = this.#rows[this.#count] ?? ({} as Particle);
      p.x = this.#sample(origin[0], area[0]);
      p.y = this.#sample(origin[1], area[1]);
      p.z = this.#sample(origin[2], area[2]);
      p.vx = this.#sample(velocity[0], spread[0]);
      p.vy = this.#sample(velocity[1], spread[1]);
      p.vz = this.#sample(velocity[2], spread[2]);
      p.gravity = spec.gravity ?? zero;
      p.life = spec.life;
      p.age = 0;
      p.color = spec.color ?? white;
      p.startSize = spec.size ?? 1;
      p.endSize = spec.endSize ?? 0;
      p.opacity = spec.opacity ?? 1;
      this.#rows[this.#count++] = p;
    }
  }

  update(dt: number) {
    if (!Number.isFinite(dt) || dt < 0) throw RangeError("Invalid particle timestep");
    for (let i = this.#count - 1; i >= 0; i--) {
      const p = this.#rows[i];
      p.age += dt;
      if (p.age + 1e-9 >= p.life) {
        this.#rows[i] = this.#rows[--this.#count];
        this.#rows[this.#count] = p;
        continue;
      }
      const [gx, gy, gz] = p.gravity;
      p.x += dt * (p.vx + 0.5 * gx * dt);
      p.y += dt * (p.vy + 0.5 * gy * dt);
      p.z += dt * (p.vz + 0.5 * gz * dt);
      p.vx += gx * dt;
      p.vy += gy * dt;
      p.vz += gz * dt;
    }
  }

  each(visit: (p: Readonly<Particle>) => void) {
    for (let i = 0; i < this.#count; i++) visit(this.#rows[i]);
  }

  inspect() {
    return { capacity: this.capacity, alive: this.#count, dropped: this.#dropped };
  }
}
