import assert from "node:assert/strict";
import { test } from "node:test";
import {
  abilities,
  abilityEvent,
  abilitySystem,
  adjust,
  applyEffect,
  hasTag,
  loadout,
  removeEffect,
  type SkillRequest,
} from "@crystal/abilities";
import { Game } from "@crystal/core";

test("A strike sees dodge protection immediately, cancels on the exact closing tick and wears off before new input", async () => {
  const game = new Game<SkillRequest>(),
    entity = game.world.create();
  const hero = loadout({
    resources: { hp: 30 },
    skills: {
      dodge: {
        duration: 5,
        blockedBy: ["hurt"],
        windows: [{ tag: "guard.evade", start: 0, end: 2 }],
      },
    },
  });
  game.world.set(entity, abilities, hero);
  const results: boolean[] = [],
    events: string[] = [];
  game.use(abilitySystem()).use({
    name: "combat",
    systems: [
      {
        phase: "late",
        run(step) {
          if (step.tick <= 3)
            results.push(
              applyEffect(step, entity, {
                id: "hit",
                duration: 2,
                grants: ["hurt.stun"],
                blockedBy: ["guard"],
                delta: { hp: -20 },
                cancelSlots: ["body"],
              }),
            );
          for (const { value } of step.events.read(abilityEvent)) events.push(value.type);
        },
      },
    ],
  });
  const dodge = { entity, skill: "dodge" };
  game.send(dodge);
  await game.step(3);
  assert.deepEqual(results, [false, false, true]);
  assert.deepEqual(events, ["start", "open", "resist", "resist", "close", "cancel", "apply"]);
  assert.equal(hero.resources.hp, 10);
  assert.ok(hasTag(hero, "hurt") && !hasTag(hero, "guard"));
  game.send(dodge);
  await game.step();
  assert.deepEqual(hero.lastRejection, {
    skill: "dodge",
    reason: "blocked",
    detail: "hurt",
    tick: 4,
  });
  game.send(dodge);
  await game.step();
  assert.deepEqual(events.slice(-3), ["expire", "start", "open"]);
  assert.ok(hasTag(hero, "guard") && !hasTag(hero, "hurt"));
  await game.dispose();
});

test("The turbo can spend a pulse on arrival and never receives one at effect expiry", async () => {
  const game = new Game<SkillRequest>(),
    entity = game.world.create();
  const car = loadout({
    resources: { charge: 0 },
    limits: { charge: 40 },
    skills: { turbo: { duration: 3, cost: { charge: 30 }, grants: ["engine.boost"] } },
  });
  game.world.set(entity, abilities, car);
  const charges: number[] = [],
    ticks: number[] = [];
  game.use(abilitySystem()).use({
    name: "road",
    systems: [
      {
        phase: "late",
        run(step) {
          if (step.tick === 1)
            applyEffect(step, entity, {
              id: "battery",
              duration: 8,
              every: 2,
              delta: { charge: 10 },
            });
          for (const { value } of step.events.read(abilityEvent))
            if (value.type === "pulse") ticks.push(step.tick);
          charges.push(car.resources.charge);
        },
      },
    ],
  });
  await game.step(4);
  game.send({ entity, skill: "turbo" });
  await game.step();
  assert.ok(hasTag(car, "engine.boost"));
  await game.step(4);
  assert.ok(!hasTag(car, "engine"));
  assert.deepEqual(charges, [10, 10, 20, 20, 0, 0, 10, 10, 10]);
  assert.deepEqual(ticks, [3, 5, 7]);
  assert.equal(adjust(car, "charge", 100), 40);
  assert.equal(adjust(car, "charge", -120), 0);
  assert.throws(() => adjust(car, "mana", 1));
  await game.dispose();
});

test("Refreshing an effect replaces its timer and removing it preserves other sources of the same tag", async () => {
  const game = new Game(),
    entity = game.world.create(),
    hero = loadout({ resources: { hp: 10 } });
  game.world.set(entity, abilities, hero);
  const ward = { id: "ward", grants: ["guard.safe"], duration: 3 };
  game.use(abilitySystem()).use({
    name: "shield",
    systems: [
      {
        phase: "late",
        run(step) {
          if (step.tick === 1 || step.tick === 3) applyEffect(step, entity, ward);
          if (step.tick === 3) applyEffect(step, entity, { id: "aura", grants: ["guard.safe"] });
          if (step.tick === 4) assert.equal(removeEffect(step, entity, "aura"), true);
          if (step.tick === 5)
            applyEffect(step, entity, { id: "heal", duration: 0, delta: { hp: 5 } });
        },
      },
    ],
  });
  await game.step(4);
  assert.ok(hasTag(hero, "guard"));
  await game.step();
  assert.equal(hero.effects.size, 1);
  assert.equal(hero.resources.hp, 15);
  await game.step();
  assert.ok(!hasTag(hero, "guard"));
  assert.equal(hero.effects.size, 0);
  await game.dispose();
});

test("A direct input-phase hit observes closed windows exactly once even when scheduled before the timer", async () => {
  const game = new Game<SkillRequest>(),
    entity = game.world.create();
  const hero = loadout({
    resources: { hp: 20 },
    skills: { dodge: { duration: 6, windows: [{ tag: "invulnerable", start: 0, end: 2 }] } },
  });
  game.world.set(entity, abilities, hero);
  const log: string[] = [];
  game.use({
    name: "early",
    systems: [
      {
        phase: "input",
        run(step) {
          if (step.tick === 3)
            applyEffect(step, entity, {
              id: "strike",
              duration: 0,
              blockedBy: ["invulnerable"],
              delta: { hp: -5 },
            });
        },
      },
    ],
  });
  game.use(abilitySystem()).use({
    name: "late",
    systems: [
      {
        phase: "late",
        run({ events }) {
          for (const { value } of events.read(abilityEvent)) log.push(value.type);
        },
      },
    ],
  });
  game.send({ entity, skill: "dodge" });
  await game.step(3);
  assert.equal(hero.resources.hp, 15);
  assert.deepEqual(log, ["start", "open", "close", "apply"]);
  await game.dispose();
});
