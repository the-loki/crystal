import assert from "node:assert/strict";
import { test } from "node:test";
import {
  abilities,
  abilityEvent,
  abilitySystem,
  hasTag,
  loadout,
  type SkillRequest,
} from "@crystal/abilities";
import { animation, animationEvent, animationSystem, control, player } from "@crystal/animation";
import { Game } from "@crystal/core";

test("A strike sampled from its first pose shares exact open, close and finish ticks with animation markers", async () => {
  const game = new Game<SkillRequest>(),
    entity = game.world.create(),
    hz = game.hz;
  const hero = loadout({
    skills: { slash: { duration: 12, windows: [{ tag: "hit.sword", start: 3, end: 7 }] } },
  });
  const frames: number[] = [];
  const p = player(
    {
      animations: [
        { name: "idle", duration: 1 },
        { name: "slash", duration: 12 / hz },
      ],
      sample(clip, time) {
        if (clip === 1) frames.push(Math.round(time * hz));
      },
    },
    {
      markers: [
        { name: "open", time: 3 / hz, clip: "slash" },
        { name: "close", time: 7 / hz, clip: "slash" },
      ],
    },
  );
  game.world.set(entity, abilities, hero).set(entity, animation, p);
  game.use(abilitySystem());
  game.use({
    name: "action",
    systems: [
      {
        phase: "update",
        run({ events }) {
          for (const { value } of events.read(abilityEvent)) {
            if (value.type !== "start") continue;
            control(p, { action: "play", clip: value.skill, loop: false });
            control(p, { action: "seek", time: 0 });
          }
        },
      },
    ],
  });
  game.use(animationSystem<SkillRequest>(() => undefined));
  const markers: string[] = [],
    windows: string[] = [],
    hits: number[] = [];
  game.use({
    name: "melee",
    systems: [
      {
        phase: "late",
        run({ events, tick }) {
          for (const { value } of events.read(animationEvent)) {
            if (value.type === "marker") markers.push(`${value.name} ${tick}`);
            if (value.type === "complete") markers.push(`finish ${tick}`);
          }
          for (const { value } of events.read(abilityEvent)) {
            if (value.type !== "start") windows.push(`${value.type} ${tick}`);
          }
          if (hasTag(hero, "hit")) hits.push(tick);
        },
      },
    ],
  });
  game.send({ entity, skill: "slash" });
  await game.step(13);
  assert.deepEqual(frames, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(windows, ["open 4", "close 8", "finish 13"]);
  assert.deepEqual(markers, windows);
  assert.deepEqual(hits, [4, 5, 6, 7]);
  await game.dispose();
});
