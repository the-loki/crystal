import assert from "node:assert/strict";
import { test } from "node:test";
import { component, World } from "../src/index.ts";

const position = component<{ x: number }>("position");
const velocity = component<number>("velocity");

test("Cached queries select live entities and preserve unrelated component values after a swap", () => {
  const world = new World();
  const moving = world.query(position, velocity);
  const a = world.create(),
    b = world.create(),
    c = world.create();
  world.set(a, position, { x: 5 }).set(a, velocity, 1);
  world.set(b, position, { x: 10 });
  world.set(c, position, { x: 9 }).set(c, velocity, -2);
  moving.each((_, p, v) => {
    p.x += v;
  });
  world.destroy(a);
  world.set(c, velocity, 3);
  moving.each((_, p, v) => {
    p.x += v;
  });
  assert.equal(world.get(b, position)?.x, 10);
  assert.equal(world.get(c, position)?.x, 10);
  assert.equal(world.get(a, velocity), undefined);
  assert.throws(() => world.set(a, position, { x: 0 }), /entity/);
  assert.notEqual(world.create(), a);
});

test("Structural edits wait for the outer query, failed traversals discard pending edits", () => {
  const world = new World();
  for (let i = 0; i < 4; i++) world.set(world.create(), velocity, i);
  const all = world.query(velocity);
  const log: number[] = [];
  all.each((id, v) => {
    assert.throws(() => world.destroy(id), /defer/);
    if (v === 0) all.each((nested) => world.defer(() => world.remove(nested, velocity)));
    log.push(v);
  });
  assert.deepEqual(log, [0, 1, 2, 3]);
  all.each(() => assert.fail("all components were removed"));
  const id = world.create();
  world.set(id, velocity, 7);
  assert.throws(
    () =>
      all.each(() => {
        world.defer(() => world.destroy(id));
        throw Error("cancel");
      }),
    /cancel/,
  );
  assert.equal(world.get(id, velocity), 7);
});

test("Inspection identifies component names without exposing live objects", () => {
  const world = new World();
  const id = world.create();
  world.set(id, position, { x: 4 }).set(id, velocity, 0);
  const page = world.inspect({ limit: 1 });
  assert.deepEqual(page, { total: 1, entities: [{ id, components: ["position", "velocity"] }] });
  assert.throws(() => world.set(id, component("position"), { x: 5 }), /position/);
  assert.deepEqual(world.inspect({ after: id }), { total: 1, entities: [] });
  assert.throws(() => world.inspect({ limit: 0 }), /limit/);
});
