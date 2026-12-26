import assert from "node:assert/strict";
import { test } from "node:test";
import {
  abilities,
  abilityEvent,
  abilitySystem,
  loadout,
  type SkillRequest,
} from "@crystal/abilities";
import { abilityOperations } from "@crystal/abilities/agent";
import { Catalog } from "@crystal/agent";
import { Game } from "@crystal/core";

type Input = { type: "skill"; command: SkillRequest } | { type: "move" };
function setup() {
  const game = new Game<Input>(),
    world = game.world,
    entity = world.create(),
    npc = world.create();
  for (const id of [entity, npc])
    world.set(
      id,
      abilities,
      loadout({
        resources: { energy: 25 },
        skills: { dash: { duration: 2, cooldown: 5, cost: { energy: 20 } } },
      }),
    );
  const path: unknown[] = [];
  game.use(abilitySystem<Input>((input) => (input.type === "skill" ? input.command : undefined)));
  game.use({
    name: "log",
    systems: [
      {
        phase: "late",
        run({ events }) {
          path.push(...events.read(abilityEvent));
        },
      },
    ],
  });
  const catalog = new Catalog();
  const remove = catalog.install(
    abilityOperations(
      { world, send: (command) => game.send({ type: "skill", command }) },
      (id) => id === entity,
    ),
  );
  return { game, catalog, entity, npc, remove, path };
}

test("Read, diagnostics and commands have separate grants and replay uses the same queue and rejection path", async () => {
  const { game, catalog, entity, npc, remove, path } = setup();
  const read = catalog.connect(["read"]),
    debug = catalog.connect(["debug"]),
    write = catalog.connect(["write"]);
  const request = { entity, skill: "dash" };
  assert.ok(!(await read.invoke("ability.use", request)).ok);
  assert.ok(!(await write.invoke("ability.use", { ...request, entity: npc })).ok);
  assert.ok(!(await write.invoke("ability.use", { ...request, skill: "__proto__" })).ok);
  assert.ok(!(await write.invoke("ability.use", { ...request, duration: 50 })).ok);
  assert.ok(!(await read.invoke("ability.explain", request)).ok);
  const end = game.record();
  game.send({ type: "move" });
  assert.ok((await write.invoke("ability.use", request)).ok);
  const before = await read.invoke("ability.state", { entities: [entity] });
  assert.ok(before.ok);
  assert.match(JSON.stringify(before.value), /"energy":25/);
  await game.step();
  const blocked = await debug.invoke("ability.explain", request);
  assert.ok(blocked.ok);
  assert.match(JSON.stringify(blocked.value), /"reason":"cooldown"/);
  assert.ok((await write.invoke("ability.use", request)).ok);
  await game.step(5);
  const state = await read.invoke("ability.state", { entities: [entity] });
  assert.ok(state.ok);
  assert.match(JSON.stringify(state.value), /"energy":5/);
  assert.match(JSON.stringify(state.value), /"reason":"cooldown"/);
  const after = await debug.invoke("ability.explain", request);
  assert.ok(after.ok);
  assert.match(JSON.stringify(after.value), /"reason":"resource"/);
  const tape = end();
  remove();
  assert.ok(!(await write.invoke("ability.use", request)).ok);
  await game.dispose();
  const replay = setup();
  await replay.game.replay(tape);
  assert.deepEqual(path, replay.path);
  await replay.game.dispose();
});

test("Diagnostics expose the remaining active window and rule fields without host-specific metadata", async () => {
  const game = new Game<SkillRequest>(),
    entity = game.world.create();
  const slash = {
    duration: 10,
    notes: "designer",
    windows: [{ tag: "blade", start: 0, end: 4, notes: "layout" }],
  };
  game.world.set(entity, abilities, loadout({ skills: { slash } }));
  game.use(abilitySystem());
  const catalog = new Catalog();
  catalog.install(abilityOperations(game));
  const inspect = catalog.connect(["read", "debug"]);
  game.send({ entity, skill: "slash" });
  await game.step(3);
  const rule = await inspect.invoke("ability.explain", { entity, skill: "slash" });
  const state = await inspect.invoke("ability.state", { entities: [entity] });
  assert.ok(rule.ok && state.ok);
  assert.doesNotMatch(JSON.stringify(rule.value), /notes/);
  assert.match(JSON.stringify(state.value), /"tag":"blade","remaining":2/);
  await game.dispose();
});
