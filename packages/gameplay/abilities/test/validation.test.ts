import assert from "node:assert/strict";
import { test } from "node:test";
import {
  abilities,
  abilitySystem,
  applyEffect,
  type Loadout,
  loadout,
  type SkillRequest,
} from "@crystal/abilities";
import { Game } from "@crystal/core";

test("Malformed rules fail at setup and effect validation never partly cancels or charges", async () => {
  const base = { duration: 3 };
  const bad: Loadout[] = [
    { state: "a..b" },
    { tags: ["a. b"] },
    { tags: "abc" as unknown as string[] },
    { skills: { slash: { duration: -1 } } },
    { skills: { slash: { ...base, blockedBy: "x" as unknown as string[] } } },
    { skills: { slash: { ...base, windows: [{ tag: "guard", start: 1, end: 4 }] } } },
    { skills: { slash: { ...base, windows: [{ tag: "guard", start: 1, end: 1 }] } } },
    {
      skills: {
        slash: {
          ...base,
          windows: [
            { tag: "guard", start: 1, end: 3 },
            { tag: "guard", start: 0, end: 2 },
          ],
        },
      },
    },
    { skills: { slash: { ...base, cost: { unknown: 1 } } } },
    { resources: { hp: 10 }, skills: { slash: { ...base, cost: { hp: -5 } } } },
    { resources: { hp: 20 }, limits: { hp: 10 } },
    { resources: { hp: Infinity } },
  ];
  for (const config of bad) assert.throws(() => loadout(config), JSON.stringify(config));
  const game = new Game<SkillRequest>(),
    entity = game.world.create();
  const hero = loadout({ skills: { slash: base }, resources: { hp: 10 } });
  game.world.set(entity, abilities, hero);
  game.use(abilitySystem()).use({
    name: "hit",
    systems: [
      {
        phase: "late",
        run(step) {
          for (const changes of [
            { delta: { hp: -2, nope: 2 } },
            { every: 0 },
            { duration: 0, grants: ["safe"] },
            { delta: { hp: NaN } },
          ]) {
            assert.throws(() =>
              applyEffect(step, entity, { id: "hit", cancelSlots: ["body"], ...changes }),
            );
          }
        },
      },
    ],
  });
  game.send({ entity, skill: "slash" });
  await game.step();
  assert.equal(hero.resources.hp, 10);
  assert.equal(hero.active.size, 1);
  assert.equal(hero.effects.size, 0);
  await game.dispose();
});
