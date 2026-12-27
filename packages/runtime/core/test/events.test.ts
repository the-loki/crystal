import assert from "node:assert/strict";
import { test } from "node:test";
import { component, event, Game, type Optional, type StepEvents } from "../src/index.ts";

test("Collision events flow between ECS systems, independent readers and exactly one tick", async () => {
  const hit = event<{ target: number; points: number }>("hit");
  const score = component<{ value: number }>("score");
  const game = new Game();
  const owner = game.world.create();
  game.world.set(owner, score, { value: 0 });
  const particles: number[] = [];
  let held: Optional<StepEvents>;
  game.use({
    name: "hit",
    systems: [
      {
        phase: "physics",
        run: ({ world, events, tick }) => {
          held = events;
          if (tick === 1)
            world.query(score).each((id) => {
              events.emit(hit, { target: id, points: 7 });
              events.emit(hit, { target: id, points: 3 });
            });
        },
      },
      {
        phase: "late",
        run: ({ world, events }) => {
          for (const { value } of events.read(hit)) {
            world.singleton(score).value += value.points;
            value.points = 0;
          }
        },
      },
      {
        phase: "late",
        run: ({ events }) => {
          for (const item of events.read(hit))
            particles.push(item.tick, item.sequence, item.value.points);
        },
      },
    ],
  });
  await game.step();
  assert.deepEqual(game.inspect().events, [{ name: "hit", count: 2 }]);
  assert.throws(() => held?.read(hit), /closed/);
  await game.step();
  assert.deepEqual(particles, [1, 1, 7, 1, 2, 3]);
  assert.equal(game.world.singleton(score).value, 10);
  assert.deepEqual(game.inspect().events, []);
});
