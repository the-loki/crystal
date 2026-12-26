import assert from "node:assert/strict";
import { test } from "node:test";
import { transform, transformPoint } from "@crystal/geometry";
import { type VolumeShape, volumeDistance, volumeWeight } from "../src/index.ts";

const sphere = { type: "sphere", center: [1, 2, 3], radius: 2 } as const;
const box = { type: "box", center: [3, 1, 2], halfExtents: [1, 2, 3] } as const;
const capsule = { type: "capsule", a: [-1, 0, 0], b: [3, 0, 0], radius: 1 } as const;

test("signed distances resolve caps, degenerate capsules, box corners and boundaries", () => {
  assert.equal(volumeDistance(sphere, [1, 2, 3]), -2);
  assert.equal(volumeDistance(sphere, [3, 2, 3]), 0);
  assert.equal(volumeDistance(box, [3, 1, 2]), -1);
  assert.equal(volumeDistance(box, [7, 7, 2]), 5);
  assert.equal(volumeDistance(capsule, [2, 1, 0]), 0);
  assert.equal(volumeDistance(capsule, [-4, 0, 0]), 2);
  assert.equal(volumeDistance(capsule, [6, 4, 0]), 4);
  assert.equal(volumeDistance({ ...capsule, b: capsule.a }, [-1, 0, 0]), -1);
  assert.equal(volumeDistance({ type: "global" }, [1e6, 0, 0]), -Infinity);
});

test("a box quaternion maps local axes into world axes even when its magnitude differs from one", () => {
  const rotated = { ...box, rotation: [0.7, -0.1, 0.5, 0.2] } as const;
  const model = transform(rotated.center, rotated.rotation);
  for (const [x, distance] of [
    [0.5, -0.5],
    [1, 0],
    [2, 1],
  ]) {
    const world = transformPoint(model, [x, 0, 0]);
    assert.ok(Math.abs(volumeDistance(rotated, world) - distance) < 1e-6);
  }
});

test("influence is constant inside and fades linearly outside in world units", () => {
  const v = { shape: sphere, blendRadius: 2, weight: 0.8 };
  assert.equal(volumeWeight(v, [1, 2, 3]), 0.8);
  assert.equal(volumeWeight(v, [3, 2, 3]), 0.8);
  assert.equal(volumeWeight(v, [4, 2, 3]), 0.4);
  assert.equal(volumeWeight(v, [5, 2, 3]), 0);
  assert.equal(volumeWeight({ ...v, enabled: false }, [1, 2, 3]), 0);
  assert.equal(volumeWeight({ shape: box }, [4, 1, 2]), 1);
  assert.equal(volumeWeight({ shape: box }, [4.001, 1, 2]), 0);
  assert.equal(volumeWeight({ shape: { type: "global" }, weight: 0.25 }, [1e6, 0, 0]), 0.25);
});

test("invalid dimensions, points, rotations or blend weights are rejected", () => {
  const shapes: VolumeShape[] = [
    { ...sphere, radius: -1 },
    { ...sphere, center: [NaN, 0, 0] },
    { ...box, halfExtents: [0, 1, 1] },
    { ...box, rotation: [0, 0, 0, 0] },
    { ...capsule, b: [Infinity, 1, 2] },
  ];
  for (const shape of shapes) assert.throws(() => volumeDistance(shape, [0, 0, 0]), RangeError);
  for (const options of [{ blendRadius: -1 }, { weight: 1.1 }, { weight: NaN }]) {
    assert.throws(() => volumeWeight({ shape: sphere, ...options }, [0, 0, 0]), RangeError);
  }
  assert.throws(() => volumeDistance(sphere, [0, NaN, 0]), RangeError);
});

test("finite rescaling of a quaternion preserves the box distance and boundary influence", () => {
  for (const q of [1e-200, 1, 1e200]) {
    const shape = { ...box, rotation: [0, 0, q, q] } as const;
    assert.ok(Math.abs(volumeDistance(shape, [6, 1, 2]) - 1) < 1e-12);
    assert.equal(volumeWeight({ shape }, [3, 2, 2]), 1);
  }
});
