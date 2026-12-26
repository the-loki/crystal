import assert from "node:assert/strict";
import test from "node:test";
import { PagePool, pageAt, pageCount, pageId } from "../src/index.ts";

test("page coordinates round trip across quadtree levels", () => {
  assert.equal(pageCount(0), 1);
  assert.equal(pageCount(3), 85);
  for (let i = 0; i < pageCount(5); i++) {
    const { level, x, y } = pageAt(i);
    assert.equal(pageId(level, x, y), i);
  }
  assert.throws(() => pageId(1, 2, 0), RangeError);
  assert.throws(() => pageAt(-1), RangeError);
  assert.throws(() => pageCount(42), RangeError);
});
test("a pinned root and an available ancestor cover missing pages even under pressure", () => {
  const pool = new PagePool({ maxLevel: 3, capacity: 3 });
  const a = pageId(1, 1, 0),
    b = pageId(2, 3, 1),
    c = pageId(3, 7, 2);
  assert.deepEqual(pool.update([a, a, b, c], 2), [
    { id: 0, slot: 0 },
    { id: a, slot: 1 },
  ]);
  assert.deepEqual(pool.lookup(c), { id: a, slot: 1 });
  assert.deepEqual(pool.update([b, c], 1), [{ id: b, slot: 2 }]);
  assert.equal(pool.lookup(c).id, b);
  assert.deepEqual(pool.update([a, c]), [{ id: c, slot: 2 }]);
  assert.equal(pool.table[b], 0);
  assert.equal(pool.table[c], 3);
  assert.deepEqual(pool.update([a, c]), []);
  pool.invalidate(a);
  assert.equal(pool.lookup(b).id, 0);
  pool.invalidate();
  assert.deepEqual(pool.update([], 1), [{ id: 0, slot: 0 }]);
  assert.equal(pool.stats().resident, 1);
});
test("destroying a pool releases its CPU page mappings", () => {
  const pool = new PagePool({ maxLevel: 6, capacity: 64 });
  pool.update([3, 10, 21]);
  pool.destroy();
  pool.destroy();
  assert.equal(pool.table.byteLength, 0);
  assert.throws(() => pool.update([0]), /destroyed/);
  assert.equal(pool.stats().resident, 0);
});

test("sliding pages keep their physical slots while overlapping keys are reassigned", () => {
  const pool = new PagePool({ maxLevel: 2, capacity: 4 });
  const start = pageId(2, 0, 1);
  pool.update([start, start + 1, start + 2]);
  pool.flush(() => {});
  pool.remap((id) => (id && id < start + 2 ? id + 1 : undefined));
  assert.equal(pool.stats().resident, 2);
  assert.equal(pool.table[start], 0);
  assert.equal(pool.lookup(start + 1).slot, 1);
  assert.equal(pool.lookup(start + 2).slot, 2);
  const dirty: number[] = [];
  pool.flush((first, last) => dirty.push(first, last));
  assert.deepEqual(dirty, [0, start + 2]);
  assert.deepEqual(pool.update([start + 1, start + 2, start + 3]), [
    { id: 0, slot: 0 },
    { id: start + 3, slot: 3 },
  ]);
});

test("invalid page remaps leave the old mapping intact", () => {
  const pool = new PagePool({ maxLevel: 2, capacity: 3 });
  pool.update([1, 2]);
  const expected = pool.table.slice();
  assert.throws(() => pool.remap(() => 1), RangeError);
  assert.throws(() => pool.remap((id) => (id ? 3 : 0)), RangeError);
  assert.throws(() => pool.remap((id) => (id ? 0 : undefined)), RangeError);
  assert.throws(() => pool.remap(() => 22), RangeError);
  assert.deepEqual(pool.table, expected);
});
