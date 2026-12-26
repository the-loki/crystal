import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/index.ts";

test("Clock advances fixed ticks, clamps catch-up and delivers inputs only once in phase order", () => {
  const game = new Game<string>({ hz: 10, maxSteps: 2 });
  const events: string[] = [];
  game.use({
    name: "motion",
    systems: [
      { phase: "late", run: ({ tick }) => events.push(`after ${tick}`) },
      {
        phase: "input",
        run: ({ tick, inputs, dt }) => {
          assert.equal(dt, 0.1);
          events.push(`before ${tick} ${inputs.join(",")}`);
        },
      },
    ],
  });
  game.send("move");
  game.send("jump");
  assert.equal(game.advance(0.05).steps, 0);
  assert.deepEqual(game.advance(0.3), { steps: 2, alpha: 0.5, dropped: 1 });
  assert.deepEqual(events, ["before 1 move,jump", "after 1", "before 2 ", "after 2"]);
  game.paused = true;
  assert.equal(game.advance(3).steps, 0);
  game.step();
  assert.equal(game.tick, 3);
  assert.throws(() => game.advance(Number.NaN), /seconds/);
  assert.throws(() => new Game({ hz: 0 }), /hz/);
});

test("Plugins unload in reverse dependency order and cannot change scheduling mid-tick", () => {
  const game = new Game();
  const log: string[] = [];
  const dependent = {
    name: "shooter",
    requires: ["aim"],
    systems: [],
    dispose() {
      log.push("shooter");
    },
  };
  assert.throws(() => game.use(dependent), /aim/);
  game.use({
    name: "aim",
    systems: [
      {
        phase: "update",
        run() {
          assert.throws(() => game.step(), /step/);
          assert.throws(() => game.unuse("shooter"), /step/);
          log.push("aim");
        },
      },
    ],
    dispose() {
      log.push("aim.off");
    },
  });
  game.use(dependent);
  assert.throws(() => game.use(dependent), /shooter/);
  assert.throws(() => game.unuse("aim"), /shooter/);
  game.step();
  assert.deepEqual(game.inspect().plugins, ["aim", "shooter"]);
  game.dispose();
  game.dispose();
  assert.deepEqual(log, ["aim", "shooter", "aim.off"]);
  assert.throws(() => game.step(), /disposed/);
});

test("Replaying a tape reproduces input and randomness from the same initial scene", () => {
  function run(seed = 11) {
    const samples: number[] = [];
    const game = new Game<{ amount: number }>({ seed });
    game.use({
      name: "roll",
      systems: [
        {
          phase: "update",
          run: ({ inputs, random }) => {
            samples.push((inputs[0]?.amount ?? 1) * random());
          },
        },
      ],
    });
    return { game, samples };
  }
  const original = run();
  const finish = original.game.record();
  const boost = { amount: 10 };
  original.game.step(2);
  original.game.send(boost);
  boost.amount = 0;
  original.game.step(2);
  const tape = finish();
  assert.deepEqual(tape.events, [{ tick: 3, inputs: [{ amount: 10 }] }]);
  const copy = run();
  copy.game.replay(tape);
  assert.equal(copy.game.tick, 4);
  assert.deepEqual(copy.samples, original.samples);
  assert.throws(() => run(14).game.replay(tape), /seed/);
  assert.throws(() => copy.game.replay(tape), /fresh/);
  assert.throws(() => run().game.replay({ ...tape, endTick: 1 }), /tick/);
});
