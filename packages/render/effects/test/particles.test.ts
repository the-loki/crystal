import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { BudgetError, Memory } from "@crystal/resources";
import { burst, createParticles, emitter, ParticlePool, particles } from "../src/index.ts";

test("A burst born in a gameplay system reaches the same tick, obeys the pool limit and expires", async () => {
  const game = new Game({ hz: 10 });
  const clouds = createParticles(2, 7);
  game.use({
    name: "hit",
    systems: [
      {
        phase: "physics",
        run: ({ tick, events }) => {
          if (tick === 1)
            events.emit(burst, {
              count: 3,
              origin: [0, 2, 0],
              velocity: [2, 2, 0],
              gravity: [0, -10, 0],
              life: 0.2,
            });
        },
      },
    ],
  });
  game.use(clouds);
  await game.step();
  const pool = game.world.singleton(particles);
  assert.deepEqual(pool.inspect(), { capacity: 2, alive: 2, dropped: 1 });
  const result: number[] = [];
  await game.step();
  pool.each(({ x, y }) => result.push(x, y));
  assert.equal(result.length, 4);
  assert.ok(Math.abs(result[0] - 0.2) < 1e-5);
  assert.ok(Math.abs(result[1] - 2.15) < 1e-5);
  await game.step();
  assert.equal(pool.inspect().alive, 0);
  await game.unuse("particles");
  assert.equal(game.world.query(particles).size, 0);
});

test("Rate emitters keep fractional spawns, preserve replay and avoid changing gameplay randomness", async () => {
  async function sample() {
    const game = new Game({ hz: 10, seed: 1 });
    const clouds = createParticles(16, 33);
    game.use(clouds);
    const id = game.world.create();
    game.world.set(id, emitter, { rate: 5, origin: [0, 0, 0], spread: [2, 3, 0], life: 1 });
    await game.step(5);
    assert.equal(clouds.pool.inspect().alive, 2);
    const x: number[] = [];
    clouds.pool.each((p) => x.push(p.x));
    game.world.remove(id, emitter);
    await game.step(11);
    assert.equal(clouds.pool.inspect().alive, 0);
    await game.dispose();
    return x;
  }
  const first = await sample();
  assert.notEqual(first[0], first[1]);
  assert.deepEqual(first, await sample());
});

test("Particle slots debit the shared RAM budget once, survive reuse and release on unload", async () => {
  const bytes = 17 * Float64Array.BYTES_PER_ELEMENT;
  const memory = new Memory({ ram: 2 * bytes });
  assert.throws(() => new ParticlePool(3, 1, memory), BudgetError);
  assert.equal(memory.status().count, 0);
  const game = new Game();
  const plugin = createParticles(2, 4, memory);
  game.use(plugin);
  const pool = plugin.pool;
  assert.equal(memory.status().ram.pinned, 2 * bytes);
  pool.emit({ origin: [2, 3, 4], color: [1, 0.5, 0.2], life: 1 }, 3);
  await game.step();
  pool.update(1);
  pool.emit({ origin: [6, 7, 8], life: 1 }, 1);
  assert.equal(pool.inspect().alive, 1);
  assert.equal(memory.status().ram.peak, 2 * bytes);
  await game.unuse("particles");
  assert.equal(memory.status().ram.used, 0);
  assert.throws(() => pool.emit({ origin: [0, 0, 0], life: 1 }, 1), /destroyed/);
  pool.destroy();
  assert.equal(memory.status().count, 0);
});

test("Expiring a particle moves its neighbor's full motion and color into the vacant slot", () => {
  const pool = new ParticlePool(2, 7);
  pool.emit({ origin: [0, 0, 0], life: 0.1 }, 1);
  pool.emit(
    {
      origin: [1, 2, 3],
      velocity: [4, 5, 6],
      gravity: [-1, 2, 4],
      color: [0.8, 0.3, 0.1],
      size: 12,
      endSize: 2,
      opacity: 0.7,
      life: 2,
    },
    1,
  );
  pool.update(0.5);
  const rows: unknown[] = [];
  pool.each((p) => rows.push(p));
  assert.deepEqual(rows, [
    {
      x: 2.875,
      y: 4.75,
      z: 6.5,
      vx: 3.5,
      vy: 6,
      vz: 8,
      gravity: [-1, 2, 4],
      color: [0.8, 0.3, 0.1],
      startSize: 12,
      endSize: 2,
      opacity: 0.7,
      life: 2,
      age: 0.5,
    },
  ]);
});
