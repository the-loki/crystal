import assert from "node:assert/strict";
import { test } from "node:test";
import type { Sound } from "@crystal/audio";
import { Game } from "@crystal/core";
import { type CueKind, chime, type WardMix } from "../index.ts";
import { createMix, type Layer } from "../mix.ts";

const initial: WardMix = {
  phase: "title",
  stage: "approach",
  bossPhase: 0,
  speed: 0,
  time: 0,
  health: 1,
};
const kinds: CueKind[] = [
  "start",
  "step",
  "jump",
  "land",
  "slash1",
  "slash2",
  "slash3",
  "roll",
  "parry",
  "guard",
  "burst",
  "heal",
  "hurt",
  "hit",
  "kill",
  "strike",
  "launch",
  "slam",
  "sweep",
  "storm",
  "lightning",
  "awaken",
  "charge",
  "checkpoint",
  "down",
  "victory",
  "thunder",
];

async function play(kinds: readonly CueKind[]) {
  const game = new Game<CueKind>();
  const state = { ...initial, phase: "play" as const };
  const mix = createMix();
  const sounds: Sound[] = [];
  game.use({
    name: "checks",
    systems: [
      {
        phase: "update",
        run({ events, inputs }) {
          for (const kind of inputs)
            events.emit(chime, { kind, pan: kind === "hit" ? 1.5 : -0.72, power: 0.7 });
        },
      },
      {
        phase: "late",
        run(step) {
          mix(
            step,
            state,
            (s) => sounds.push(s),
            () => {},
          );
        },
      },
    ],
  });
  try {
    for (const kind of kinds) {
      game.send(kind);
      await game.step(17);
    }
    return sounds;
  } finally {
    await game.dispose();
  }
}

test("each declared cue reaches the stereo mix reproducibly at the emitting step", async () => {
  const track = await play(kinds);
  assert.deepEqual(track, await play(kinds));
  assert.deepEqual(
    track.map((s) => s.clip),
    kinds,
  );
  for (const s of track) {
    assert.ok(Number(s.volume) > 0 && Number(s.volume) < 1);
    assert.equal(s.pan, s.clip === "hit" ? 1 : -0.72);
  }
});

test("crowded collision bursts are bounded and preserve the strongest location", async () => {
  const game = new Game();
  const mix = createMix();
  const requests: Sound[] = [];
  game.use({
    name: "multi-hit",
    systems: [
      {
        phase: "late",
        run(step) {
          for (let i = 0; i < 90; i++)
            step.events.emit(chime, {
              kind: "hit",
              pan: i === 89 ? 0.8 : -0.5,
              power: (i + 1) / 90,
            });
          step.events.emit(chime, { kind: "slash2", power: 0 });
          mix(
            step,
            initial,
            (r) => requests.push(r),
            () => {},
          );
        },
      },
    ],
  });
  try {
    await game.step(2);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].pan, 0.8);
  } finally {
    await game.dispose();
  }
});

test("crossing water, low health and the Warden's second phase have independent layers", async () => {
  const game = new Game();
  const state = { ...initial };
  const levels = new Map<Layer, number>();
  const mix = createMix();
  game.use({
    name: "intensity",
    systems: [
      {
        phase: "late",
        run(step) {
          mix(
            step,
            state,
            () => {},
            (name, volume) => {
              assert.ok(volume >= 0 && volume <= 1);
              levels.set(name, volume);
            },
          );
        },
      },
    ],
  });
  try {
    await game.step(15);
    const water = Number(levels.get("falls"));
    assert.equal(levels.get("pulse"), 0);
    assert.equal(levels.get("battle"), 0);
    state.stage = "bridge";
    state.phase = "play";
    state.health = 0.21;
    await game.step(15);
    assert.ok(Number(levels.get("falls")) > water);
    assert.ok(Number(levels.get("pulse")) > 0);
    state.stage = "warden";
    state.bossPhase = 1;
    state.health = 0.8;
    await game.step(15);
    const combat = Number(levels.get("battle"));
    assert.ok(combat > 0);
    state.bossPhase = 2;
    await game.step(15);
    assert.ok(Number(levels.get("battle")) > combat);
    assert.ok(Number(levels.get("fury")) > 0);
    state.phase = "victory";
    await game.step(15);
    assert.equal(levels.get("pulse"), 0);
    assert.equal(levels.get("fury"), 0);
  } finally {
    await game.dispose();
  }
});

test("three high priority cues keep headroom when the same impact ends an encounter", async () => {
  const game = new Game();
  const mix = createMix();
  const requests: Sound[] = [];
  game.use({
    name: "storm",
    systems: [
      {
        phase: "late",
        run(step) {
          for (const kind of [
            "step",
            "hit",
            "kill",
            "burst",
            "lightning",
            "victory",
            "parry",
          ] as const)
            step.events.emit(chime, { kind });
          mix(
            step,
            initial,
            (s) => requests.push(s),
            () => {},
          );
        },
      },
    ],
  });
  try {
    await game.step(1);
    assert.deepEqual(
      requests.map((s) => s.clip),
      ["victory", "burst", "parry"],
    );
    assert.ok(requests.reduce((n, s) => n + Number(s.volume), 0) < 1);
  } finally {
    await game.dispose();
  }
});
