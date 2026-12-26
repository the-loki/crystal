import assert from "node:assert/strict";
import test from "node:test";
import { archHeight, landmarks, sites } from "../landmarks.ts";
import { Model } from "../model.ts";

test("Lantern stops are above water, the bridge meets its banks and the city uses instancing", () => {
  const model = new Model();
  landmarks(model);
  const list = model.batches();
  assert.equal(sites.length, 3);
  assert.ok(sites.every((site) => site.at[1] > 0.8));
  assert.ok(archHeight(0) > archHeight(1) + 1);
  assert.equal(archHeight(-1), archHeight(1));
  assert.ok(list.length < 45);
  assert.ok(list.some((group) => group.instances.length > 2000));
  assert.ok(list.every((group) => group.mesh.vertices.every(Number.isFinite)));
});

import { garden } from "../garden.ts";
import { height } from "../mountains.ts";

test("Forest scatter is reproducible, with a clear lake and a distant alpine skyline", () => {
  const make = () => {
    const model = new Model();
    garden(model, 732);
    return model.batches();
  };
  const a = make(),
    b = make();
  const count = a.reduce((n, g) => n + g.instances.length, 0);
  assert.ok(count >= 3500);
  assert.ok(a.length <= 46);
  assert.deepEqual(
    a.map((g) => g.instances.at(-1)?.model),
    b.map((g) => g.instances.at(-1)?.model),
  );
  assert.ok(a.every((g) => g.mesh.vertices.every(Number.isFinite)));
  assert.ok(height(0, 0) < 0);
  assert.ok(Array.from({ length: 120 }, (_, i) => height(i - 60, -85)).some((y) => y > 15));
});

import { drift, riverLights } from "../drift.ts";

test("Decorative motion repeats for a frozen frame without changing collision or shadow data", () => {
  const a = drift(3.2),
    b = drift(3.2),
    c = drift(9);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.length > 96 && a.every((item) => item.model.every(Number.isFinite)));
  assert.ok(riverLights().length >= 16);
});

test("Broad opaque surfaces block details without duplicating decorative triangles", () => {
  const model = new Model();
  landmarks(model);
  garden(model);
  const groups = model.batches();
  const blockers = groups.filter((g) => g.mesh.occluder);
  const triangles = (g: (typeof groups)[number]) =>
    (g.mesh.indices.length / 3) * g.instances.length;
  assert.equal(
    groups.reduce((n, g) => n + triangles(g), 0),
    1099146,
  );
  assert.ok(blockers.some((g) => g.surface === "wood"));
  assert.ok(blockers.some((g) => g.surface === "stone"));
  assert.ok(blockers.some((g) => g.surface === "tile"));
  assert.ok(blockers.every((g) => g.surface !== "foliage" && g.surface !== "custom"));
  assert.ok(blockers.reduce((n, g) => n + triangles(g), 0) < 50000);
});

test("Leaf trajectories keep motion IDs until a leaf wraps to the top", () => {
  const a = drift(0),
    b = drift(1);
  assert.equal(new Set(a.map((item) => item.motionId)).size, a.length);
  let wrapped = 0;
  for (let i = 0; i < a.length; i++) {
    const jump = b[i].model[13] > a[i].model[13];
    if (jump) wrapped++;
    assert.equal(a[i].motionId !== b[i].motionId, jump);
  }
  assert.ok(wrapped > 0 && wrapped < a.length);
});
