import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Mesh, MeshData, Renderer } from "@crystal/renderer";
import { createFoes, type FoeInput, foeSockets, foeSpecs, foeSurfaceWGSL } from "../index.ts";

function scene(budget = Infinity) {
  const data = new Map<Mesh, MeshData>();
  const variant = new Set<number>();
  const renderer: Pick<Renderer, "createMesh" | "createMaterial"> = {
    createMesh(geometry) {
      if (data.size === budget) throw Error("budget");
      const mesh = {
        destroy: () => {
          data.delete(mesh);
        },
      };
      data.set(mesh, geometry);
      return mesh;
    },
    createMaterial(options = {}) {
      const v = options.variant ?? 0;
      assert.ok(v >= 550 && v < 600);
      variant.add(v);
      return {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          variant.delete(v);
        },
      };
    },
  };
  return { data, renderer, variant };
}
function input(): FoeInput[] {
  return foeSpecs.map(() => ({ position: [0, 0, 0] as Vec3, yaw: 0, time: 0.74 }));
}
test("Shared meshes retain independent enemy visibility, hit intensity and stable movement IDs", () => {
  const { renderer, data, variant } = scene();
  const foes = createFoes(renderer);
  const states = input();
  states[0].visible = false;
  states[1].hit = 0.84;
  states[5].stage = 2;
  const samples = foes.update(states);
  assert.equal(samples.length, 6);
  assert.deepEqual(samples[5], foeSockets(5, states[5]));
  assert.equal(variant.size, 3);
  assert.ok(foeSurfaceWGSL.includes("materialVariant"));
  assert.ok(foes.batches.length < 49);
  assert.ok(
    foes.batches.some(
      (b) =>
        b.instances.some((s) => s.parameter === 0.84) && b.instances.some((s) => s.parameter === 0),
    ),
  );
  for (const batch of foes.batches)
    assert.equal(new Set(batch.instances.map((i) => i.motionId)).size, batch.instances.length);
  for (const s of states) s.visible = false;
  foes.update(states);
  assert.equal(
    foes.batches.reduce((n, b) => n + b.instances.length, 0),
    0,
  );
  assert.throws(() => foes.update(states.slice(1)));
  foes.destroy();
  foes.destroy();
  assert.equal(data.size, 0);
  assert.equal(variant.size, 0);
  assert.throws(() => foes.update(states));
});
test("Grounded armor clears the floor, and opening the warden increases its silhouette", () => {
  const { renderer, data } = scene();
  const foes = createFoes(renderer);
  function extent(slot: number, stage: 1 | 2, pose: Partial<FoeInput> = {}) {
    const samples = input();
    for (const [i, s] of samples.entries()) {
      s.visible = i === slot;
      s.stage = stage;
      Object.assign(s, pose);
    }
    foes.update(samples);
    let low = Infinity,
      high = -Infinity,
      left = Infinity,
      right = -Infinity,
      triangles = 0;
    for (const { mesh, instances } of foes.batches) {
      const part = data.get(mesh);
      assert.ok(part);
      const v = part.vertices;
      for (const { model } of instances) {
        triangles += part.indices.length / 3;
        for (let i = 0; i < v.length; i += 12) {
          const [x, y] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
          low = Math.min(low, y);
          high = Math.max(high, y);
          left = Math.min(left, x);
          right = Math.max(right, x);
        }
      }
    }
    return { low, high, width: right - left, triangles };
  }
  const guard = extent(0, 1);
  const wing = extent(3, 1);
  const warden = extent(5, 1);
  const awakened = extent(5, 2);
  assert.ok(
    Math.abs(guard.low) < 0.015 && Math.abs(guard.high - 2.12) < 0.1,
    JSON.stringify(guard),
  );
  assert.ok(wing.low > 1.11 && wing.high < 2.88 && wing.width > 1.92, JSON.stringify(wing));
  assert.ok(
    Math.abs(warden.low) < 0.04 && Math.abs(warden.high - 6.64) < 0.32,
    JSON.stringify(warden),
  );
  assert.ok(awakened.width > warden.width + 1.2, JSON.stringify({ warden, awakened }));
  assert.ok(warden.triangles > 145000 && warden.triangles < 520000, JSON.stringify(warden));
  assert.ok(guard.triangles < 150000 && wing.triangles < 80000);
  for (const slot of [0, 1, 2, 3, 5]) {
    for (const phase of [0.35, 0.53, 0.66, 0.81, 1]) {
      const { low } = extent(slot, 2, { dead: true, phase });
      assert.ok(low > -0.04, JSON.stringify({ slot, phase, low }));
      if (phase === 1) assert.ok(low < 0.04, JSON.stringify({ slot, phase, low }));
    }
  }
  foes.destroy();
});
test("Failed enemy allocation releases meshes and materials", () => {
  const { renderer, data, variant } = scene(9);
  assert.throws(() => createFoes(renderer), /budget/);
  assert.equal(data.size, 0);
  assert.equal(variant.size, 0);
});
test("Wind-up energy concentrates on the active weapon and follows the attack", () => {
  const { renderer } = scene();
  const foes = createFoes(renderer);
  const states = input();
  for (const [slot, action, phase] of [
    [0, "strike", 0.4],
    [3, "shoot", 0.5],
    [5, "sweep", 0.4],
    [5, "slam", 0.53],
    [5, "storm", 0.55],
  ] as const) {
    for (const [i, s] of states.entries()) s.visible = slot === i;
    Object.assign(states[slot], { action, phase });
    foes.update(states);
    const charges = foes.batches.flatMap((b) => b.instances.map((i) => i.roughness ?? 0));
    const low = Math.min(...charges),
      high = Math.max(...charges);
    assert.ok(low > 0 && high > low * 2 && high > 0.84, action);
  }
  foes.destroy();
});
test("Warden transformation stays continuous late in a session", () => {
  const { renderer } = scene();
  const foes = createFoes(renderer);
  const states = input();
  function frame(phase: number) {
    states[5] = { ...states[5], time: 9817.14 + phase, action: "awaken", phase };
    foes.update(states);
    return foes.batches.flatMap((batch) => batch.instances.flatMap((i) => Array.from(i.model)));
  }
  const a = frame(0.42),
    b = frame(0.421);
  const largest = Math.max(...a.map((x, i) => Math.abs(x - b[i])));
  assert.ok(largest < 0.12, String(largest));
  foes.destroy();
});

test("contact light stays concentrated on the struck parts of each rig", () => {
  const { renderer } = scene();
  const foes = createFoes(renderer);
  const states = input();
  for (const slot of [0, 3, 5]) {
    for (const [i, s] of states.entries()) s.visible = i === slot;
    const target = states[slot];
    target.position = [37, 1.6, -14];
    target.hit = 0.8;
    foes.update(states);
    const flash = foes.batches.flatMap((b) => b.instances.map((i) => i.parameter ?? 0));
    assert.equal(Math.max(...flash), target.hit);
    assert.ok(Math.min(...flash) < 0.25, String(slot));
    target.hit = 0;
    foes.update(states);
    assert.ok(foes.batches.every((b) => b.instances.every((i) => !i.parameter)));
  }
  foes.destroy();
});

test("the three sentinels keep their own crown, shield and patina when a neighbor is hidden", () => {
  const { renderer } = scene(),
    foes = createFoes(renderer);
  const states = input();
  const sample = (slot: number) =>
    foes.batches.flatMap((row) =>
      row.instances
        .filter((i) => Math.floor(Number(i.motionId) / 32) === slot)
        .map((i) => ({ tint: i.tint, model: Array.from(i.model) })),
    );
  const [a, b, c] = foes.update(states);
  assert.deepEqual(a, b);
  assert.deepEqual(a, c);
  const [first, second, third] = [0, 1, 2].map(sample);
  assert.ok(first.length > 16);
  for (const [l, r] of [
    [first, second],
    [second, third],
    [third, first],
  ]) {
    assert.equal(l.length, r.length);
    const unique = l.filter((i, j) => i.model.some((x, k) => Math.abs(x - r[j].model[k]) > 0.01));
    assert.ok(unique.some((i) => i.model[13] > 1.6));
    assert.ok(unique.some((i) => i.model[13] < 1.5));
    assert.notDeepEqual(
      l.map((i) => i.tint),
      r.map((i) => i.tint),
    );
  }
  states[0].visible = false;
  foes.update(states);
  assert.deepEqual(sample(1), second);
  assert.deepEqual(sample(2), third);
  foes.destroy();
});
