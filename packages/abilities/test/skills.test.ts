import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type AbilityEvent,
  abilities,
  abilityEvent,
  abilitySystem,
  cancelSkill,
  cooldownLeft,
  explain,
  hasTag,
  loadout,
  type SkillRequest,
  skillRequest,
} from "@crystal/abilities";
import { Game } from "@crystal/core";

test("A high-priority event beats queued input, holds the slot once and retains the activation cooldown", async () => {
  const game = new Game<SkillRequest>(),
    entity = game.world.create();
  const actor = loadout({
    resources: { stamina: 50 },
    skills: {
      attack: { duration: 3, cost: { stamina: 20 } },
      dash: { duration: 2, priority: 3, cooldown: 4, cost: { stamina: 10 } },
    },
  });
  const log: AbilityEvent[] = [];
  game.world.set(entity, abilities, actor);
  game.use({
    name: "dodge",
    systems: [
      {
        phase: "input",
        run({ events, tick }) {
          if (tick === 1) events.emit(skillRequest, { entity, skill: "dash" });
        },
      },
    ],
  });
  game.use(abilitySystem()).use({
    name: "hud",
    systems: [
      {
        phase: "late",
        run({ events }) {
          for (const e of events.read(abilityEvent)) log.push(e.value);
        },
      },
    ],
  });
  game.send({ entity, skill: "attack" });
  game.send({ entity, skill: "attack" });
  await game.step();
  assert.deepEqual(
    log.map((item) => item.type),
    ["start", "reject", "reject"],
  );
  assert.equal(actor.active.get("body")?.skill, "dash");
  assert.equal(actor.lastRejection?.reason, "busy");
  assert.equal(actor.lastRejection?.detail, "dash");
  assert.equal(actor.resources.stamina, 40);
  assert.equal(cooldownLeft(actor, "dash"), 4);
  await game.step();
  assert.ok(actor.active.has("body"));
  game.send({ entity, skill: "dash" });
  await game.step();
  assert.deepEqual(
    log.slice(-2).map((item) => item.type),
    ["finish", "reject"],
  );
  assert.equal(actor.lastRejection?.reason, "cooldown");
  assert.equal(actor.lastRejection?.remaining, 2);
  assert.equal(actor.active.size, 0);
  await game.step();
  game.send({ entity, skill: "dash" });
  game.send({ entity, skill: "dash" });
  await game.step();
  assert.equal(actor.resources.stamina, 30);
  assert.deepEqual(
    log.slice(-2).map((item) => item.type),
    ["start", "reject"],
  );
  await game.dispose();
});

test("A follow-up can replace a slash only inside its half-open combo window and only after all costs pass", async () => {
  const game = new Game<SkillRequest>(),
    entity = game.world.create();
  const actor = loadout({
    state: "live.ground",
    resources: { power: 10, charge: 0 },
    skills: {
      slash: {
        duration: 6,
        grants: ["battle.melee"],
        windows: [
          { tag: "blade.hit", start: 0, end: 2 },
          { tag: "combo.open", start: 2, end: 4 },
        ],
      },
      follow: {
        duration: 3,
        cost: { power: 5, charge: 1 },
        requires: ["live", "combo"],
        interrupts: ["slash"],
      },
      dash: { duration: 2, slot: "feet", blockedBy: ["battle"] },
    },
  });
  game.world.set(entity, abilities, actor);
  const log: string[] = [];
  game.use(abilitySystem()).use({
    name: "capture",
    systems: [
      {
        phase: "late",
        run({ events }) {
          for (const { value: e } of events.read(abilityEvent)) {
            if ("skill" in e) log.push([e.type, e.skill, "tag" in e ? e.tag : ""].join(" ").trim());
          }
        },
      },
    ],
  });
  const send = (skill: string) => game.send({ entity, skill });
  send("slash");
  await game.step();
  assert.deepEqual(log, ["start slash", "open slash blade.hit"]);
  assert.ok(hasTag(actor, "blade") && hasTag(actor, "battle"));
  send("follow");
  await game.step();
  assert.deepEqual(explain(actor, "follow"), { reason: "required", detail: "combo" });
  assert.deepEqual(explain(actor, "dash"), { reason: "blocked", detail: "battle" });
  send("follow");
  await game.step();
  assert.ok(!hasTag(actor, "blade") && hasTag(actor, "combo"));
  assert.equal(actor.lastRejection?.reason, "resource");
  assert.equal(actor.resources.power, 10);
  assert.equal(actor.active.get("body")?.skill, "slash");
  actor.resources.charge = 1;
  send("follow");
  await game.step();
  assert.deepEqual(log.slice(-3), ["close slash combo.open", "cancel slash", "start follow"]);
  assert.ok(!hasTag(actor, "battle") && !hasTag(actor, "combo"));
  assert.deepEqual(actor.resources, { power: 5, charge: 0 });
  await game.step(3);
  send("slash");
  await game.step(4);
  assert.ok(hasTag(actor, "combo"));
  await game.step();
  assert.ok(!hasTag(actor, "combo"));
  assert.deepEqual(explain(actor, "follow"), { reason: "required", detail: "combo" });
  await game.dispose();
});

test("Equal priority keeps input order, exact interruption and independent slots survive a direct cancellation", async () => {
  const game = new Game<SkillRequest>(),
    entity = game.world.create();
  const hero = loadout({
    skills: {
      "hit.one": { duration: 5, windows: [{ tag: "hit", start: 0, end: 5 }] },
      other: { duration: 5, interrupts: ["hit", "hit.one"] },
      prefix: { duration: 5, interrupts: ["hit"] },
      shield: { duration: 9, slot: "arm" },
    },
  });
  const events: string[] = [];
  game.world.set(entity, abilities, hero);
  game.use(abilitySystem()).use({
    name: "after",
    systems: [
      {
        phase: "late",
        run(step) {
          if (step.tick === 2) assert.ok(cancelSkill(step, entity, "hit.one", "parried"));
          for (const { value: v } of step.events.read(abilityEvent))
            if ("skill" in v)
              events.push([v.type, v.skill, "reason" in v ? v.reason : ""].join(" ").trim());
        },
      },
    ],
  });
  for (const skill of ["hit.one", "other", "shield"]) game.send({ entity, skill });
  await game.step();
  assert.equal(hero.active.size, 2);
  game.send({ entity, skill: "prefix" });
  await game.step();
  assert.deepEqual(events, [
    "start hit.one",
    "open hit.one",
    "reject other busy",
    "start shield",
    "reject prefix busy",
    "close hit.one",
    "cancel hit.one parried",
  ]);
  assert.equal(hero.active.size, 1);
  assert.ok(hero.active.has("arm") && !hasTag(hero, "hit"));
  game.world.destroy(entity);
  game.send({ entity, skill: "other" });
  await game.step();
  assert.equal(events.at(-1), "reject other missing");
  await game.dispose();
});
