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

test("Service convoys use separate opposing lanes and never wrap over exposed track", () => {
  const { paints, build } = inspect();
  const gorge = build();
  function sample(time: number) {
    const cars = gorge
      .update(eye, time, 1, eye)
      .filter((row) => row.pbr && paints.get(row.pbr) === 1702);
    return cars.flatMap((row) =>
      row.instances.map(({ model: m }) => {
        const x = m[12] + 7768,
          z = m[14] - 6392;
        assert.equal(m[13], 482);
        return { u: 0.46947156 * x + 0.88294759 * z, v: 0.46947156 * z - 0.88294759 * x };
      }),
    );
  }
  const first = sample(9),
    next = sample(10);
  assert.ok(first.length >= 18 && first.length < 68);
  for (const [i, { u, v }] of first.entries()) {
    assert.ok(Math.abs(v) > 4 && Math.abs(v) < 19);
    if (Math.abs(u) < 768) {
      const speed = (next[i].u - u) * Math.sign(v);
      assert.ok(speed > 17 && speed < 39);
    }
  }
  for (let i = 0; i < 240; i++) {
    const vehicles = sample(i * 0.5);
    const lanes = new Map<number, number[]>();
    for (const { u, v } of vehicles) {
      const lane = Math.round(v);
      const positions = lanes.get(lane) ?? [];
      for (const other of positions) assert.ok(Math.abs(u - other) > 19);
      positions.push(u);
      lanes.set(lane, positions);
    }
  }
  assert.deepEqual(sample(9), first);
  gorge.destroy();
});

test("Inspection gondolas ride beneath the two sagged ropes above the safe river corridor", () => {
  const { build, paints, points } = inspect();
  const span = build();
  const cabins = (time: number) =>
    span.update(eye, time, 1, eye).filter((row) => row.pbr && paints.get(row.pbr) === 1706);
  const one = cabins(12);
  assert.equal(one[0]?.instances.length, 2);
  let low = Infinity;
  points(one, ([x, y, z]) => {
    assert.ok(Math.abs(0.46947156 * (z - 6392) - 0.88294759 * (x + 7768) - 127) < 17);
    low = Math.min(low, y);
  });
  assert.ok(low > 346);
  const first = one[0].instances[0].model.slice();
  const second = cabins(13)[0].instances[0].model;
  const delta = Math.hypot(first[12] - second[12], first[14] - second[14]);
  assert.ok(delta > 7 && delta < 22);
  assert.deepEqual(cabins(12)[0].instances[0].model, first);
  span.destroy();
});

test("Gondolas stop above the station sill on both sides", () => {
  const { build, paints, points } = inspect();
  const gorge = build();
  const parked = gorge
    .update(eye, Math.PI / 0.046, 1, eye)
    .filter((row) => row.pbr && paints.get(row.pbr) === 1706);
  let bottom = Infinity;
  points(parked, ([, y]) => {
    bottom = Math.min(bottom, y);
  });
  assert.ok(bottom > 424.5 && bottom < 426.5);
  gorge.destroy();
});
