import assert from "node:assert/strict";
import { test } from "node:test";
import { abilities, abilityEvent, changeState, hasTag, inState, loadout } from "@crystal/abilities";
import { Game } from "@crystal/core";

test("Transitions exit leaves before parents, preserve common ancestors and match complete tag segments", async () => {
  const game = new Game<string>(),
    entity = game.world.create();
  const hero = loadout({ state: "live.ground.idle", tags: ["gear.sword.red", "team.blue"] });
  game.world.set(entity, abilities, hero);
  assert.ok(inState(hero, "live.ground") && hasTag(hero, "live"));
  assert.ok(hasTag(hero, "gear.sword") && !hasTag(hero, "gear.s"));
  assert.ok(!inState(hero, "gear.sword"));
  const values: string[] = [];
  game.use({
    name: "movement",
    systems: [
      {
        phase: "update",
        run(step) {
          for (const state of step.inputs) changeState(step, entity, state);
          for (const { value } of step.events.read(abilityEvent)) {
            if (value.type === "enter" || value.type === "exit")
              values.push(`${value.type} ${value.state}`);
          }
        },
      },
    ],
  });
  game.send("live.air.jump");
  game.send("live.air.jump");
  await game.step();
  assert.equal(hero.state, "live.air.jump");
  assert.ok(!hasTag(hero, "live.ground") && hasTag(hero, "live.air"));
  assert.deepEqual(values, [
    "exit live.ground.idle",
    "exit live.ground",
    "enter live.air",
    "enter live.air.jump",
  ]);
  await game.dispose();
});
