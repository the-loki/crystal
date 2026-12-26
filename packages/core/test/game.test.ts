import assert from "node:assert/strict";
import { test } from "node:test";
import { event, Game, type SystemTiming } from "../src/index.ts";

test("Clock advances fixed ticks, clamps catch-up and delivers inputs only once in phase order", async () => {
  const game = new Game<string>({ hz: 10, maxSteps: 2 });
  const events: string[] = [];
  game.use({
    name: "motion",
    systems: [
      {
        phase: "late",
        run: ({ tick }) => {
          events.push(`after ${tick}`);
        },
      },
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
  assert.equal((await game.advance(0.05)).steps, 0);
  assert.deepEqual(await game.advance(0.3), { steps: 2, alpha: 0.5, dropped: 1 });
  assert.deepEqual(events, ["before 1 move,jump", "after 1", "before 2 ", "after 2"]);
  game.paused = true;
  assert.equal((await game.advance(3)).steps, 0);
  await game.step();
  assert.equal(game.tick, 3);
  await assert.rejects(game.advance(Number.NaN), /seconds/);
  assert.throws(() => new Game({ hz: 0 }), /hz/);
});

test("Plugins unload in reverse dependency order and cannot change scheduling mid-tick", async () => {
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
        async run() {
          await assert.rejects(game.step(), /step/);
          await assert.rejects(game.unuse("shooter"), /step/);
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
  await assert.rejects(game.unuse("aim"), /shooter/);
  await game.step();
  assert.deepEqual(game.inspect().plugins, ["aim", "shooter"]);
  await game.dispose();
  await game.dispose();
  assert.deepEqual(log, ["aim", "shooter", "aim.off"]);
  await assert.rejects(game.step(), /disposed/);
});

test("Replaying a tape reproduces input and randomness from the same initial scene", async () => {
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
  await original.game.step(2);
  original.game.send(boost);
  boost.amount = 0;
  await original.game.step(2);
  const tape = finish();
  assert.deepEqual(tape.events, [{ tick: 3, inputs: [{ amount: 10 }] }]);
  const copy = run();
  await copy.game.replay(tape);
  assert.equal(copy.game.tick, 4);
  assert.deepEqual(copy.samples, original.samples);
  await assert.rejects(run(14).game.replay(tape), /seed/);
  await assert.rejects(copy.game.replay(tape), /fresh/);
  await assert.rejects(run().game.replay({ ...tape, endTick: 1 }), /tick/);
});

test("A pending physics job holds back the tick, events and following input until it resolves", async () => {
  const game = new Game<number>();
  let finish: () => void = () => {};
  const job = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const states: number[] = [];
  game.use({
    name: "solver",
    systems: [
      {
        phase: "physics",
        async run() {
          await job;
        },
      },
      {
        phase: "late",
        run({ inputs }) {
          states.push(...inputs);
        },
      },
    ],
  });
  game.send(1);
  const advance = game.step();
  assert.equal(game.tick, 0);
  assert.deepEqual(states, []);
  game.send(2);
  await assert.rejects(game.step(), /step/);
  finish();
  await advance;
  assert.deepEqual(states, [1]);
  await game.step();
  assert.deepEqual(states, [1, 2]);
});

test("A sampled advance attributes event counts and the whole asynchronous wait to their systems", async () => {
  const game = new Game({ hz: 1 });
  const hit = event<number>("hit");
  let resume: () => void = () => {};
  const job = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const log: SystemTiming[] = [];
  game
    .use({
      name: "motion",
      systems: [
        { phase: "late", run() {} },
        {
          phase: "input",
          run({ events }) {
            events.emit(hit, 1);
          },
        },
      ],
    })
    .use({
      name: "solver",
      systems: [
        {
          phase: "physics",
          async run({ events }) {
            await job;
            events.emit(hit, 2);
            events.emit(hit, 3);
          },
        },
      ],
    });
  const advancing = game.advance(2, (timing) => log.push(timing));
  assert.deepEqual(
    log.map((s) => s.plugin),
    ["motion"],
  );
  const start = performance.now();
  await new Promise((resolve) => setTimeout(resolve, 5));
  const waited = performance.now() - start;
  resume();
  await advancing;
  assert.deepEqual(
    log.slice(0, 3).map(({ wallMs: _, ...s }) => s),
    [
      {
        tick: 1,
        plugin: "motion",
        phase: "input",
        index: 1,
        events: 1,
        awaited: false,
        failed: false,
      },
      {
        tick: 1,
        plugin: "solver",
        phase: "physics",
        index: 0,
        events: 2,
        awaited: true,
        failed: false,
      },
      {
        tick: 1,
        plugin: "motion",
        phase: "late",
        index: 0,
        events: 0,
        awaited: false,
        failed: false,
      },
    ],
  );
  assert.ok(log[1].wallMs >= waited);
  assert.deepEqual(
    log.map((s) => s.tick),
    [1, 1, 1, 2, 2, 2],
  );
  await game.unuse("motion");
  await game.step(1, (timing) => log.push(timing));
  assert.equal(log.at(-1)?.plugin, "solver");
  await game.step();
  assert.equal(log.length, 7);
});

test("A rejected tick cannot publish events or make a recorded prefix unplayable", async () => {
  const hit = event<number>("hit");
  const miss = event<number>("miss");
  function fresh() {
    return new Game<string>().use({
      name: "worker",
      systems: [
        {
          phase: "physics",
          async run({ inputs, events }) {
            if (inputs.includes("fail")) {
              events.emit(miss, 0);
              throw Error("Job failed");
            }
            events.emit(hit, 1);
          },
        },
      ],
    });
  }
  const game = fresh();
  const finish = game.record();
  game.send("ok");
  await game.step();
  game.send("fail");
  await assert.rejects(game.step(), /Job failed/);
  const tape = finish();
  assert.equal(tape.endTick, 1);
  assert.deepEqual(tape.events, [{ tick: 1, inputs: ["ok"] }]);
  assert.deepEqual(game.inspect().events, [{ name: "hit", count: 1 }]);
  const copy = fresh();
  await copy.replay(tape);
  assert.equal(copy.tick, 1);
});

test("Replay freezes its tape and excludes live input even while a physics worker yields", async () => {
  const received: string[] = [];
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const game = new Game<string>().use({
    name: "physics",
    systems: [
      {
        phase: "physics",
        async run({ tick, inputs }) {
          if (tick === 1) await gate;
          received.push(...inputs);
        },
      },
    ],
  });
  const tape = {
    hz: 60,
    seed: 1,
    plugins: ["physics"],
    events: [{ tick: 3, inputs: ["original"] }],
    endTick: 3,
  };
  const playing = game.replay(tape);
  tape.events[0].inputs[0] = "mutated";
  assert.throws(() => game.send("keyboard"), /replay/);
  await assert.rejects(game.step(), /step/);
  release();
  await playing;
  assert.deepEqual(received, ["original"]);
  game.send("unlocked");
  await game.step();
  assert.deepEqual(received, ["original", "unlocked"]);
});

test("An interrupted replay releases the input lock", async () => {
  const game = new Game<string>().use({
    name: "physics",
    systems: [
      {
        phase: "physics",
        run() {
          throw Error("Simulation interrupted");
        },
      },
    ],
  });
  await assert.rejects(
    game.replay({ hz: 60, seed: 1, plugins: ["physics"], events: [], endTick: 2 }),
    /interrupted/,
  );
  game.send("retry");
  assert.equal(game.inspect().pending, 1);
});

test("A recording stops at a full tick when its input, time or content limit is exceeded", async () => {
  for (const limits of [
    { maxTicks: 1 },
    { maxInputs: 2 },
    { accept: (batch: readonly string[]) => !batch.includes("blocked") },
  ]) {
    const game = new Game<string>();
    const finish = game.record(limits);
    game.send("go");
    await game.step();
    game.send("more");
    game.send("blocked");
    await game.step(3);
    assert.equal(game.tick, 4);
    const tape = finish();
    assert.equal(tape.truncated, true);
    assert.equal(tape.endTick, 1);
    assert.deepEqual(tape.events, [{ tick: 1, inputs: ["go"] }]);
    const other = new Game<string>();
    await other.replay(tape);
    assert.equal(other.tick, 1);
    assert.throws(finish, /stopped/);
  }
});

test("Recording one command at the last permitted tick preserves an exact tape", async () => {
  const game = new Game<number>();
  assert.throws(() => game.record({ maxTicks: 0 }), /maxTicks/);
  assert.throws(() => game.record({ maxInputs: 1.2 }), /maxInputs/);
  const finish = game.record({ maxTicks: 3, maxInputs: 1 });
  await game.step(2);
  game.send(4);
  await game.step();
  const tape = finish();
  assert.deepEqual(tape, {
    seed: 1,
    hz: 60,
    plugins: [],
    endTick: 3,
    events: [{ tick: 3, inputs: [4] }],
  });
});

test("A recording filter failure truncates the tape without interrupting the game", async () => {
  const game = new Game<number>();
  const finish = game.record({
    accept() {
      throw Error("Unrepresentable input");
    },
  });
  game.send(1);
  await game.step(3);
  assert.equal(game.tick, 3);
  assert.equal(game.paused, false);
  const tape = finish();
  assert.equal(tape.endTick, 0);
  assert.equal(tape.truncated, true);
});

test("A first failed tick can mutate the world and no longer qualifies as a replay target", async () => {
  const game = new Game();
  game.use({
    name: "broken",
    systems: [
      {
        phase: "input",
        run({ world }) {
          world.create();
          throw Error("incomplete");
        },
      },
    ],
  });
  await assert.rejects(game.step(), /incomplete/);
  assert.equal(game.tick, 0);
  assert.throws(() => game.record(), /fresh/);
  await assert.rejects(
    game.replay({ hz: 60, seed: 1, plugins: ["broken"], endTick: 1, events: [] }),
    /fresh/,
  );
});

test("Retrying after a partial system failure cannot extend the last reproducible prefix", async () => {
  const game = new Game<string>().use({
    name: "spawn",
    systems: [
      {
        phase: "update",
        run({ world, inputs }) {
          world.create();
          if (inputs.includes("fail")) throw Error("Only partly committed");
        },
      },
    ],
  });
  const finish = game.record();
  game.send("ok");
  await game.step();
  game.send("fail");
  await assert.rejects(game.step(), /partly/);
  game.send("retry");
  await game.step();
  assert.equal(game.tick, 2);
  assert.equal(game.world.inspect().total, 3);
  const tape = finish();
  assert.equal(tape.endTick, 1);
  assert.equal(tape.truncated, true);
  assert.deepEqual(tape.events, [{ tick: 1, inputs: ["ok"] }]);
});
