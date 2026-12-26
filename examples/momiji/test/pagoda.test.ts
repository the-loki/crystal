import assert from "node:assert/strict";
import { test } from "node:test";
import { Model } from "../model.ts";
import { pagoda } from "../pagoda.ts";

test("The five-storey pagoda shares repeated tiles and lattice pieces in large batches", () => {
  const scene = new Model();
  pagoda(scene);
  const batches = scene.batches();
  const count = (kind: string) =>
    batches.filter((b) => b.surface === kind).reduce((n, b) => n + b.instances.length, 0);
  assert.ok(count("tile") > 400);
  assert.ok(count("wood") > 500);
  assert.ok(batches.length <= 28);
  for (const b of batches) {
    assert.ok(b.mesh.vertices.every(Number.isFinite));
    assert.ok(b.instances.every((i) => i.model.every(Number.isFinite)));
  }
});
