import assert from "node:assert/strict";
import { test } from "node:test";
import { bakeIrradiance, sampleIrradiance } from "@crystal/lights/baked/volume";

const patch = {
  origin: [-0.5, 1, -0.5],
  u: [1, 0, 0],
  v: [0, 0, 1],
  normal: [0, -1, 0],
  albedo: [0.5, 0.25, 0],
  irradiance: [4 * Math.PI, 2 * Math.PI, 1],
} as const;
const room = {
  min: [-1, -1, -1],
  max: [1, 1, 1],
  grid: [1, 1, 1],
  samples: 1,
  patches: [patch],
} as const;

test("A directional probe transfers incident color only to the facing lobe", () => {
  const brick = bakeIrradiance(room);
  const facing = sampleIrradiance(brick, [0, 0, 0], [0, 1, 0]);
  assert.deepEqual(facing, [2, 0.5, 0]);
  assert.deepEqual(sampleIrradiance(brick, [0, 0, 0], [0, -1, 0]), [0, 0, 0]);
  assert.deepEqual(sampleIrradiance(brick, [0, 0, 0], [1, 0, 0]), [0, 0, 0]);
  assert.ok(Math.abs(sampleIrradiance(brick, [0, 0, 0], [3, 3, 0])[0] - 1) < 1e-6);
});

test("Probe interpolation clamps inside a brick and leaves its neighbours unaffected", () => {
  const brick = bakeIrradiance({ ...room, grid: [2, 1, 1], min: [-0.5, -1, -1], max: [1.5, 1, 1] });
  const sample = (x: number) => sampleIrradiance(brick, [x, 0, 0], [0, 1, 0])[0];
  assert.equal(sample(0.25), 1.625);
  assert.equal(sample(-0.5), 2);
  assert.equal(sample(1.3), 0.5);
  assert.equal(sample(1.5), 0);
  assert.equal(sample(-0.51), 0);
  const eight = bakeIrradiance({ ...room, grid: [2, 2, 2] });
  assert.ok(Math.abs(sampleIrradiance(eight, [0, 0, 0], [0, 1, 0])[0] - 0.74196) < 0.001);
});

test("Regions sharing one edge stop light leaking through a wall between probes", () => {
  const left = { ...patch, origin: [-1, 0, -0.5], u: [0, 1, 0], normal: [1, 0, 0] } as const;
  const options = {
    ...room,
    patches: [left],
    blockers: [{ ...left, origin: [0, 0, -0.5] as const }],
  };
  const joined = bakeIrradiance({ ...options, grid: [2, 1, 1] });
  const dark = bakeIrradiance({ ...options, min: [0, -1, -1] });
  const lit = bakeIrradiance({ ...options, max: [0, 1, 1] });
  const value = (cell: typeof joined, x: number) =>
    sampleIrradiance(cell, [x, 0, 0], [-1, 0, 0])[0];
  assert.ok(value(joined, 0.05) > 0.1);
  assert.equal(value(dark, 0.05), 0);
  assert.equal(value(lit, -0.05), 2);
  assert.equal(value(lit, 0), 0);
});

test("Probe bake and CPU lookups reject malformed grids, bounds and vectors", () => {
  assert.throws(() => bakeIrradiance({ ...room, grid: [1.5, 2, 2] }), /grid/);
  assert.throws(() => bakeIrradiance({ ...room, grid: [0, 1, 1] }), /grid/);
  assert.throws(() => bakeIrradiance({ ...room, min: [1, -1, -1] }), /bound/);
  assert.throws(() => bakeIrradiance({ ...room, max: [1, 1, NaN] }), /bound/);
  assert.throws(
    () => bakeIrradiance({ ...room, min: [1e10, 0, 0], max: [1e10 + 1, 1, 1] }),
    /bound/,
  );
  const brick = bakeIrradiance(room);
  assert.throws(() => sampleIrradiance(brick, [0, 0, 0], [0, 0, 0]), /normal/);
  assert.throws(() => sampleIrradiance(brick, [Infinity, 0, 0], [0, 1, 0]), /point/);
  assert.throws(
    () => sampleIrradiance({ ...brick, pixels: new Float16Array(3) }, [0, 0, 0], [0, 1, 0]),
    /payload/,
  );
});
