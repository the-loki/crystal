import { component, event, type Optional, type Plugin, type Query } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import { type Burst, ParticlePool, type ParticleSpec } from "./pool.ts";

export * from "./pool.ts";

export interface Emitter extends ParticleSpec {
  rate: number;
  carry?: number;
}

export const particles = component<ParticlePool>("effects.particles");
export const burst = event<Burst>("effects.burst");
export const emitter = component<Emitter>("effects.emitter");

function spawn(pool: ParticlePool, e: Emitter, dt: number) {
  if (!Number.isFinite(e.rate) || e.rate < 0) throw RangeError("Invalid emission rate");
  const requested = (e.carry ?? 0) + e.rate * dt;
  const count = Math.floor(requested + 1e-10);
  e.carry = Math.max(0, requested - count);
  if (count) pool.emit(e, count);
}

export function createParticles<Input>(
  capacity = 2048,
  seed = 1,
  memory?: Memory,
): Plugin<Input> & { pool: ParticlePool } {
  const pool = new ParticlePool(capacity, seed, memory);
  let detach: Optional<() => void>;
  let sources: Optional<Query<[Emitter]>>;
  return {
    name: "particles",
    pool,
    systems: [
      {
        phase: "late",
        run({ world, events, dt }) {
          if (!sources) {
            const owner = world.create();
            world.set(owner, particles, pool);
            sources = world.query(emitter);
            detach = () => world.destroy(owner);
          }
          pool.update(dt);
          for (const { value } of events.read(burst)) pool.emit(value, value.count);
          sources.each((_, e) => spawn(pool, e, dt));
        },
      },
    ],
    dispose() {
      pool.destroy();
      detach?.();
      sources = undefined;
      detach = undefined;
    },
  };
}
export { type Firework, FireworkRenderer } from "./fireworks.ts";
export { createRain, type RainField, type RainFrame, rainMesh } from "./rain.ts";
export { ParticleRenderer } from "./render.ts";
