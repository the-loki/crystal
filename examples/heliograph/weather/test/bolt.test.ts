import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { Sheet } from "../../wake/sheet.ts";
import { channels, emit, strikeCapacity } from "../bolt.ts";
import { front } from "../front.ts";

const storm = front(() => 1376);
function at(time: number) {
  const f = storm.at(time);
  assert.ok(f);
  return f;
}
const flash = at(4.25);
const eye: Vec3 = [12804, 1917, -1570];

test("A storm channel stays attached to the terrain and every fork starts on a parent", () => {
  const paths = channels(flash);
  assert.ok(paths.length > 12);
  assert.deepEqual(paths[0].points.at(-1), flash.point);
  assert.ok(paths[0].points[0][1] > 2440);
  const seen = new Set<Vec3>();
  for (const [i, path] of paths.entries()) {
    const a = path.points[0],
      b = path.points[path.points.length - 1];
    if (i) assert.ok(seen.has(a));
    assert.ok(a[1] > b[1]);
    for (const p of path.points) {
      assert.ok(p.every(Number.isFinite));
      seen.add(p);
    }
  }
  assert.deepEqual(paths, channels(at(4.71)));
  assert.notDeepEqual(paths, channels(at(46.25)));
});

test("Ribbons use one continuous edge per join, and are stable across rewinds", () => {
  const sheet = new Sheet(strikeCapacity);
  assert.equal(sheet.layout().indices.length, 6 * strikeCapacity);
  const render = (t: number, from: Vec3) => {
    const strike = at(t);
    sheet.begin(strike.point, strike.strength);
    emit(sheet, channels(strike), from);
    assert.ok(sheet.count > 256 && sheet.count <= strikeCapacity);
    assert.ok(sheet.vertices.every(Number.isFinite));
    return sheet.vertices.slice();
  };
  const first = render(4.25, eye);
  for (let i = 1; i < 128; i++) {
    const start = i * 48;
    assert.deepEqual(first.slice(start - 24, start), first.slice(start, start + 24));
  }
  assert.notDeepEqual(first, render(4.25, [12918, 1200, -2841]));
  assert.deepEqual(first, render(4.25, eye));
  const small = new Sheet(1);
  assert.throws(() => emit(small, channels(flash), eye), RangeError);
});
