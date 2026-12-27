import assert from "node:assert/strict";
import { test } from "node:test";
import { bakeLightmap } from "@crystal/lights/baked";

const receiver = { origin: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], normal: [0, 1, 0] } as const;
const panel = {
  ...receiver,
  origin: [0, 1, 0],
  normal: [0, -1, 0],
  albedo: [0.5, 0.25, 0],
  irradiance: [4 * Math.PI, 2 * Math.PI, 1],
} as const;
const unit = { width: 1, height: 1, receiver, patches: [panel], samples: 1 } as const;

test("Unit facing patches transfer reflected irradiance, with no direct or ambient term", () => {
  const map = bakeLightmap(unit);
  assert.deepEqual([...map.pixels], [2, 0.5, 0, 1]);
  assert.deepEqual(map.sample(0.5, 0.5), [2, 0.5, 0]);
  assert.deepEqual(bakeLightmap({ ...unit, patches: [] }).sample(0, 0), [0, 0, 0]);
  const far = bakeLightmap({ ...unit, patches: [{ ...panel, origin: [0, 2, 0] }] });
  assert.deepEqual(far.sample(0.5, 0.5), [0.5, 0.125, 0]);
});

test("Occluders block finite segments only, and a half panel blocks half of a symmetric source", () => {
  const obstacle = { origin: [0, 0.5, 0], u: [1, 0, 0], v: [0, 0, 1] } as const;
  const options = { ...unit, samples: 4 };
  const clear = bakeLightmap(options).sample(0, 0)[0];
  const full = bakeLightmap({ ...options, blockers: [obstacle] });
  const half = bakeLightmap({ ...options, blockers: [{ ...obstacle, u: [0.5, 0, 0] }] });
  const behind = bakeLightmap({ ...options, blockers: [{ ...obstacle, origin: [0, 2, 0] }] });
  assert.ok(clear > 1);
  assert.equal(full.sample(0, 0)[0], 0);
  assert.equal(half.sample(0, 0)[0], clear / 2);
  assert.equal(behind.sample(0, 0)[0], clear);
  const back = bakeLightmap({ ...unit, patches: [{ ...panel, normal: [0, 1, 0] }] });
  assert.deepEqual(back.sample(0, 0), [0, 0, 0]);
});

test("UV sampling matches clamped bilinear filtering after half-float quantization", () => {
  const map = bakeLightmap({ ...unit, width: 2, receiver: { ...receiver, u: [2, 0, 0] } });
  assert.equal(map.pixels.byteLength, 16);
  assert.equal(map.sample(-1, 0)[0], 2);
  assert.equal(map.sample(1.2, 1)[0], 0.5);
  assert.equal(map.sample(0.5, 0.5)[0], 1.25);
  assert.throws(() => map.sample(Number.NaN, 0), /UV/);
});

test("Discretization stays finite near the source and rejects invalid planes", () => {
  const bright = {
    ...panel,
    origin: [0, 0.001, 0] as const,
    albedo: [1, 1, 1] as const,
    irradiance: [1e8, 1, 0] as const,
  };
  const close = bakeLightmap({ ...unit, patches: [bright] });
  assert.deepEqual(close.sample(0.5, 0.5), [65504, 1, 0]);
  assert.throws(() => bakeLightmap({ ...unit, width: 0 }), /dimensions/);
  assert.throws(() => bakeLightmap({ ...unit, samples: 1.5 }), /dimensions/);
  assert.throws(
    () => bakeLightmap({ ...unit, receiver: { ...receiver, normal: [1, 0, 0] } }),
    /normal/,
  );
  assert.throws(
    () => bakeLightmap({ ...unit, patches: [{ ...panel, albedo: [1, 2, 3] }] }),
    /albedo/,
  );
  assert.throws(() => bakeLightmap({ ...unit, blockers: [{ ...receiver, u: [0, 0, 0] }] }), /area/);
});
