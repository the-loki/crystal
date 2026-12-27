import assert from "node:assert/strict";
import { test } from "node:test";
import { bakeLightmap, type Patch, type Plane } from "@crystal/lights/baked";
import { bakeIrradiance, sampleIrradiance } from "@crystal/lights/baked/volume";
import type { Vec3 } from "@crystal/renderer";

const up: Vec3 = [0, 1, 0];
const down: Vec3 = [0, -1, 0];
const unit = { origin: [-0.5, 0, -0.5], u: [1, 0, 0], v: [0, 0, 1], normal: up } as const;
const white = { albedo: [1, 1, 1], irradiance: [1, 1, 1] } as const;
const plane = (y: number, x = -1, z = -1, w = 2, d = 2): Plane => ({
  origin: [x, y, z],
  u: [w, 0, 0],
  v: [0, 0, d],
});
const facing = (y: number): Patch => ({ ...plane(y), normal: down, ...white });
const surface = { width: 1, height: 1, receiver: unit, integration: "projected" } as const;
function pixel(patch: Patch, blockers: Plane[] = [], samples = 1) {
  const map = bakeLightmap({ ...surface, patches: [patch], blockers, samples });
  return map.sample(0.5, 0.5)[0];
}
const close = (a: number, b: number) =>
  assert.ok(Math.abs(a - b) < 0.00029, `${a} differs from ${b}`);

// A fine midpoint integral of the two cosine factors with a unit diffuse source.
function reference(fn: (x: number, z: number) => number) {
  const width = 460;
  let sum = 0;
  for (let i = 0; i < width; i++)
    for (let j = 0; j < width; j++)
      sum += fn(((i + 0.5) * 2) / width - 1, ((j + 0.5) * 2) / width - 1);
  return (sum * 4) / (Math.PI * width * width);
}

test("Projected form factors match independent area integration in the near and far field", () => {
  for (const h of [0.2, 0.54, 1, 2, 13.2]) {
    const value = pixel(facing(h));
    close(
      value,
      reference((x, z) => (h * h) / (x * x + h * h + z * z) ** 2),
    );
    assert.equal(value, pixel(facing(h), [], 7));
  }
  for (const h of [0.004, 0.000001, 1e-11]) assert.equal(pixel(facing(h)), 1);
  assert.equal(pixel(facing(0)), 0);
  assert.equal(pixel({ ...facing(0.4), normal: up }), 0);
  assert.equal(pixel(facing(-1)), 0);
});

test("Horizon clipping handles a vertical source, oblique edges and either winding", () => {
  const panel: Patch = {
    ...white,
    origin: [1, -1, -1],
    normal: [-1, 0, 0],
    u: [0, 2, 0],
    v: [0, 0, 2],
  };
  const value = pixel(panel);
  close(
    value,
    reference((h, z) => Math.max(0, h) / (1 + h * h + z * z) ** 2),
  );
  assert.equal(pixel({ ...panel, u: panel.v, v: panel.u }), value);
  const skew: Patch = { ...facing(1.4), u: [2, 0, 0.7] };
  close(
    pixel(skew),
    reference((x, z) => 1.4 ** 2 / (x * x + 1.4 ** 2 + (z + 0.35 * (x + 1)) ** 2) ** 2),
  );
});

test("A blocker only removes the part of a patch hidden before the ray endpoint", () => {
  const patch = facing(1);
  const half = plane(0.5, -1, -1, 1, 2);
  const full = pixel(patch);
  close(pixel(patch, [half]), full / 2);
  close(pixel(patch, [half, half]), full / 2);
  close(pixel(patch, [half, plane(0.7, -1, -1, 2, 1)]), full / 4);
  assert.equal(pixel(patch, [plane(0.4)]), 0);
  assert.equal(pixel(patch, [plane(1), plane(0), plane(-1), plane(1.3)]), full);
  assert.equal(pixel(patch, [plane(0.5, 2, 1), plane(0.5, -2, -2, 0.2, 0.2)]), full);
  const through = { origin: [-0.5, 0.5, -1], u: [1, 1, 0], v: [0, 0, 2] } as const;
  close(pixel(patch, [through]), full / 2);
});

test("Directional bricks respect sender occlusion and preserve unrelated lobes", () => {
  const lower = { ...facing(0.05), irradiance: [0.3, 0.5, 1] } as const;
  const brick = bakeIrradiance({
    min: [-1, -1, -1],
    max: [1, 1, 1],
    grid: [1, 1, 1],
    integration: "projected",
    patches: [facing(0.5), lower],
  });
  const [r, g, b] = sampleIrradiance(brick, [0, 0, 0], up);
  close(r, pixel(lower));
  close(b, pixel(facing(0.05)));
  close(r, 0.3 * b);
  close(g, 0.5 * b);
  assert.deepEqual(sampleIrradiance(brick, [0, 0, 0], down), [0, 0, 0]);
  assert.throws(() => pixel({ ...lower, albedo: [-1, 1, 1] }), RangeError);
  assert.throws(() => pixel({ ...lower, u: [0, 0, 0] }), RangeError);
  assert.throws(() => pixel(lower, [plane(0.1, 0, 0, 0)]), RangeError);
});
