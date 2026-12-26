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

test("Joins follow sparse rows through replacements and unrelated structural churn", () => {
  const world = new World();
  const name = component<string>("name");
  const a = world.create(),
    b = world.create(),
    c = world.create();
  const selected = world.query(position, velocity, name);
  assert.equal(selected.size, 0);
  for (const id of [a, b, c]) world.set(id, position, { x: id * 2 });
  for (const id of [c, a]) world.set(id, velocity, id);
  for (const id of [b, c, a]) world.set(id, name, String(id));
  assert.equal(selected.size, 2);
  world.set(c, velocity, 100);
  const values: number[] = [];
  selected.each((id, p, v, n) => {
    assert.equal(String(id), n);
    values.push(p.x + v);
  });
  assert.deepEqual(
    values.sort((a, b) => a - b),
    [3, 106],
  );
  world.remove(a, position);
  world.set(b, velocity, 4);
  world.destroy(c);
  assert.equal(selected.size, 1);
  selected.each((id, p, v, n) => assert.deepEqual([id, p.x, v, n], [b, 4, 4, "2"]));
});

test("Game-wide state is a component with one owner, never an implicit second store", () => {
  const world = new World();
  const score = component<{ points: number }>("score");
  assert.throws(() => world.singleton(score), /score.*0/);
  const round = world.create();
  world.set(round, score, { points: 0 });
  world.singleton(score).points += 10;
  assert.equal(world.get(round, score)?.points, 10);
  const other = world.create();
  world.set(other, score, { points: 1 });
  assert.throws(() => world.singleton(score), /score.*2/);
  world.destroy(round);
  assert.equal(world.singleton(score).points, 1);
});

test("clearing a world invalidates cached joins and never recycles an old entity ID", () => {
  const world = new World();
  const position = component<number>("position"),
    direction = component<number>("direction");
  const rows = world.query(position, direction);
  const old = world.create();
  world.set(old, position, 1).set(old, direction, 2);
  assert.equal(rows.size, 1);
  assert.throws(() => rows.each(() => world.clear()), /defer/);
  world.clear();
  assert.equal(rows.size, 0);
  const id = world.create();
  assert.ok(id > old);
  world.set(id, direction, -1).set(id, position, 3);
  const values: number[] = [];
  rows.each((entity, pos, dir) => {
    values.push(entity, pos, dir);
  });
  assert.deepEqual(values, [id, 3, -1]);
});

test("required component reads distinguish absent rows from empty payloads", () => {
  const world = new World(),
    id = world.create(),
    tag = component<void>("selected");
  assert.throws(() => world.require(id, position), new RegExp(`position.*${id}`));
  world.set(id, tag, undefined).set(id, position, { x: 4 });
  world.require(id, position).x = 6;
  assert.equal(world.get(id, position)?.x, 6);
  assert.equal(world.require(id, tag), undefined);
  world.destroy(id);
  assert.throws(() => world.require(id, tag), /selected/);
});
