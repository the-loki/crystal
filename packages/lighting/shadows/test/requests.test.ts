import assert from "node:assert/strict";
import test from "node:test";
import { PagePool, pageAt, pageId } from "@crystal/pages";
import { priorities } from "../src/requests.ts";

const frame = {
  camera: [0, 0, 0] as const,
  light: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
};

function receivers() {
  const pages = [];
  for (let level = 10; level >= 3; level--) {
    const half = 1 << (level - 1);
    for (let y = -4; y < 4; y++)
      for (let x = -4; x < 4; x++) {
        if (level < 10 && Math.max(Math.abs(x + 0.5), Math.abs(y + 0.5)) < 2) continue;
        pages.push(pageId(level, half + x, half + y));
      }
  }
  return pages;
}

test("world shadow demand keeps fine receivers and a coarser canopy in one bounded pool", () => {
  const input = receivers();
  const wanted = priorities(input, 63, frame);
  assert.deepEqual(wanted, priorities(input.reverse(), 63, frame));
  assert.equal(new Set(wanted).size, 63);
  const pool = new PagePool({ capacity: 64, maxLevel: 10 });
  pool.update(wanted, 8);
  for (const x of [511, 512])
    for (const y of [511, 512]) {
      const id = pageId(10, x, y);
      assert.equal(pool.lookup(id).id, id, "near pages must arrive within the first write budget");
    }
  pool.update(wanted);
  for (const id of input) {
    const level = pageAt(pool.lookup(id).id).level;
    assert.ok(level >= pageAt(id).level - 2, `Excessive fallback for ${id} to L${level}`);
  }
});

test("shadow demand follows the projected camera across a fixed light projection", () => {
  const input = receivers();
  const first = priorities(input, 63, { ...frame, camera: [5 / 1024, -3 / 1024, 0] });
  assert.equal(first[0], pageId(10, 514, 513));
  assert.deepEqual(priorities(input, 0, frame), []);
  assert.deepEqual(priorities([], 100, frame), []);
  assert.equal(priorities(input, 1, frame).length, 1);
});

test("projection snap grid must coincide with a real page level", async () => {
  const { VirtualShadows } = await import("../src/index.ts");
  for (const snapLevel of [0, -1, 3.5, 5, NaN]) {
    assert.throws(() => new VirtualShadows({ maxLevel: 4, snapLevel }), RangeError);
  }
});
