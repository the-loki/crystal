import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import {
  type AnimationInput,
  animation,
  animationEvent,
  animationSystem,
  control,
  type PlayerOptions,
  player,
} from "../src/index.ts";

function target() {
  const frames: number[][] = [];
  return {
    frames,
    animations: [
      { name: "run", duration: 1 },
      { name: "idle", duration: 2 },
    ],
    sample(clip: number, seconds: number) {
      frames.push([clip, seconds]);
    },
    blend(...args: number[]) {
      frames.push(args);
    },
  };
}

function scene(options: PlayerOptions = {}, hz = 4) {
  const game = new Game<AnimationInput>({ hz });
  const id = game.world.create(),
    model = target(),
    received: string[] = [];
  const state = player(model, {
    markers: [
      { clip: "run", time: 0.25, name: "start" },
      { clip: "run", time: 0.5, name: "a" },
      { clip: 0, time: 0.5, name: "b" },
      { clip: 0, time: 0.75, name: "end" },
    ],
    ...options,
  });
  game.world.set(id, animation, state);
  game.use(animationSystem());
  game.use({
    name: "observe",
    systems: [
      {
        phase: "late",
        run({ events }) {
          for (const { value: event } of events.read(animationEvent))
            received.push(`${event.entity}:${event.type === "marker" ? event.name : event.type}`);
        },
      },
    ],
  });
  return { game, id, model, state, received };
}

test("Slice wraps emit time-ordered markers, boundary, and entry even across several periods", async () => {
  const { game, received, state } = scene({ clip: "run", start: 0.25, end: 0.75, speed: 4 });
  await game.step();
  assert.deepEqual(received, Array(2).fill(["1:a", "1:b", "1:end", "1:loop", "1:start"]).flat());
  assert.equal(state.track.time, 0.25);
  received.length = 0;
  game.send({ entity: 1, change: { action: "play", clip: 0, start: 0.25, end: 0.75, speed: -2 } });
  await game.step();
  assert.deepEqual(received, ["1:a", "1:b", "1:start", "1:loop", "1:end"]);
  assert.equal(state.track.time, 0.75);
  await game.dispose();
});

test("Single shot stops once, seek is silent, pause freezes both tracks and resumes on fixed ticks", async () => {
  const { game, received, state, model } = scene({ loop: false }, 10);
  await game.step(12);
  assert.equal(state.track.time, 1);
  assert.deepEqual(received, ["1:start", "1:a", "1:b", "1:end", "1:complete"]);
  assert.equal(model.frames.length, 11);
  received.length = 0;
  game.send({ entity: 1, change: { action: "seek", time: 0.7 } });
  await game.step();
  assert.equal(state.track.time, 0.7);
  assert.deepEqual(received, []);
  game.send({ entity: 1, change: { action: "play", clip: 1, fade: 0.2 } });
  await game.step();
  const sample = model.frames.at(-1);
  assert.ok(sample);
  assert.equal(sample[0], 0);
  assert.ok(Math.abs(sample[1] - 0.8) < 1e-6);
  assert.deepEqual(sample.slice(2), [1, 0.1, 0.5]);
  assert.deepEqual(received, []);
  game.send({ entity: 1, change: { action: "pause" } });
  await game.step(5);
  assert.equal(model.frames.at(-1), sample);
  game.send({ entity: 1, change: { action: "resume" } });
  await game.step();
  assert.deepEqual(model.frames.at(-1), [1, 0.2]);
  await game.dispose();
});

test("Retargeted fades complete in order without popping or accumulating an unbounded stack", async () => {
  const { game, state, model } = scene();
  control(state, { action: "play", clip: 1, fade: 0.5 });
  await game.step();
  control(state, { action: "play", clip: 1, fade: 1 });
  control(state, { action: "play", clip: 0, fade: 0.5 });
  await game.step();
  assert.deepEqual(model.frames.at(-1), [1, 0.5]);
  await game.step();
  assert.deepEqual(model.frames.at(-1), [1, 0.75, 0, 0.25, 0.5]);
  game.world.destroy(1);
  const length = model.frames.length;
  await game.step();
  assert.equal(model.frames.length, length);
  await game.dispose();
});

test("ECS removal cannot reorder same-tick events, and one mutable target cannot run twice", async () => {
  const { game, received } = scene();
  for (let i = 0; i < 3; i++)
    game.world.set(
      game.world.create(),
      animation,
      player(target(), { markers: [{ clip: 0, time: 0.25, name: "x" }] }),
    );
  game.world.destroy(2);
  await game.step();
  assert.deepEqual(received, ["1:start", "3:x", "4:x"]);
  const model = target();
  game.world.set(3, animation, player(model)).set(4, animation, player(model));
  await assert.rejects(game.step(), /target/);
  await game.dispose();
});

test("Invalid durations, indices, rates and marker ranges are rejected before playback", () => {
  const model = target();
  for (const options of [
    { clip: 99 },
    { clip: "bad" },
    { speed: Infinity },
    { speed: 17 },
    { start: 0.7, end: 0.7 },
    { start: -1 },
    { end: 2 },
    { markers: [{ clip: 0, time: 2, name: "high" }] },
  ])
    assert.throws(() => player(model, options));
  const state = player(model);
  assert.throws(() => control(state, { action: "play", clip: 1, fade: -1 }));
  assert.equal(state.track.clip, 0);
  assert.throws(() => control(state, { action: "seek", time: NaN }));
});

test("A stopped clip still changes pose, while very short repeating slices bound event traffic", async () => {
  const { game, model, state, received } = scene();
  control(state, { action: "play", clip: 1, speed: 0, start: 0.7 });
  await game.step(3);
  assert.deepEqual(model.frames, [
    [0, 0],
    [1, 0.7],
  ]);
  control(state, { action: "play", clip: 0, end: 0.001, speed: 4 });
  await game.step();
  assert.deepEqual(received, [...Array(8).fill("1:loop"), "1:skipped"]);
  assert.ok(Math.abs(state.track.time) < 1e-10);
  await game.dispose();
});

test("A shared stateless scheduler resolves each world's own animation query", async () => {
  const system = animationSystem();
  const a = new Game<AnimationInput>().use(system),
    b = new Game<AnimationInput>().use(system);
  const first = target(),
    second = target();
  a.world.set(a.world.create(), animation, player(first));
  b.world.create();
  b.world.set(b.world.create(), animation, player(second));
  await a.step();
  await b.step(2);
  assert.equal(first.frames.length, 2);
  assert.equal(second.frames.length, 3);
  await a.dispose();
  await b.dispose();
});
