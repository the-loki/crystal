import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { burst, createParticles, emitter, particles } from "../src/index.ts";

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
