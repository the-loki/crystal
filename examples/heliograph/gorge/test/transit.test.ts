import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { Batch } from "@crystal/renderer";
import { eye, inspect } from "./field.ts";

test("Two opposing electric trains clear their lower tunnel and keep a constant carriage pitch", () => {
  const { paints, build, points } = inspect();
  const gorge = build();
  const shot = (time: number) =>
    gorge.update(eye, time, 1, eye).filter((row) => row.pbr && paints.get(row.pbr) === 1701);
  const positions = (rows: Batch[]) => {
    const trains: [number[], number[]] = [[], []];
    for (const row of rows)
      for (const { model: m } of row.instances) {
        const x = m[12] + 7768,
          z = m[14] - 6392;
        const u = 0.46947156 * x + 0.88294759 * z,
          v = 0.46947156 * z - 0.88294759 * x;
        assert.ok(Math.abs(Math.abs(v) - 9) < 0.003);
        trains[Number(v > 0)].push(u);
      }
    return trains.map((t) => t.sort((a, b) => a - b));
  };
  const line = shot(18);
  let min = Infinity,
    max = -Infinity;
  points(line, ([x, y, z]) => {
    const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
    assert.ok(Math.abs(Math.abs(v) - 9) < 3);
    max = Math.max(y, max);
    min = Math.min(y, min);
  });
  assert.ok(min > 455.77 && min < 455.85 && max > 460 && max < 467);
  const first = positions(line),
    next = positions(shot(19));
  for (const [i, train] of first.entries()) {
    assert.ok(train.length >= 9 && train.length <= 16);
    for (let j = 1; j < train.length; j++)
      assert.ok(Math.abs(train[j] - train[j - 1] - 24) < 0.004);
    const delta = (next[i][1] - train[1]) * (i ? -1 : 1);
    assert.ok(delta > 40 && delta < 68);
  }
  assert.deepEqual(positions(shot(18)), first);
  const versions = line.map((row) => row.revision);
  shot(18);
  assert.deepEqual(
    line.map((row) => row.revision),
    versions,
  );
  gorge.destroy();
});
