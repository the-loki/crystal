import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import type { DynamicMesh, Mesh, MeshData, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { foeSpecs } from "../../foes/index.ts";
import { heroSockets } from "../../hero/index.ts";
import { type CombatStep, combatSurfaceWGSL, createCombatFX } from "../index.ts";

function stage(failure = Infinity) {
  const data = new Map<Mesh, MeshData>();
  let writes = 0,
    materials = 0;
  const renderer: Pick<Renderer, "createDynamicMesh" | "createMaterial"> = {
    createDynamicMesh(initial) {
      if (data.size === failure) throw Error("mesh budget");
      const mesh = {
        destroy() {
          data.delete(mesh);
        },
        write(vertices: Float32Array) {
          assert.equal(initial.vertices.length, vertices.length);
          assert.ok(vertices.every(Number.isFinite));
          data.set(mesh, { ...initial, vertices: vertices.slice() });
          writes++;
        },
      } as DynamicMesh;
      data.set(mesh, initial);
      return mesh;
    },
    createMaterial({ variant = 0 } = {}) {
      assert.ok(variant >= 650 && variant < 700);
      materials++;
      return {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          materials--;
        },
      };
    },
  };
  return {
    renderer,
    data,
    get writes() {
      return writes;
    },
    get materials() {
      return materials;
    },
  };
}
type Rig = ReturnType<typeof createCombatFX>;
const zero: Vec3 = [0, 0, 0],
  eye: Vec3 = [0.2, 2, -5];
function scene(time = 0): CombatStep {
  const view = { position: zero, time, yaw: 0 };
  return { time, hero: view, foes: foeSpecs.map(() => ({ ...view, visible: false })) };
}
function vertices(fx: Rig, rig: ReturnType<typeof stage>) {
  const result: number[] = [];
  for (const { instances, mesh } of fx.batches) {
    if (!instances.length) continue;
    const data = rig.data.get(mesh);
    assert.ok(data);
    for (let i = 0; i < data.vertices.length; i += 12)
      if (data.vertices[i + 11] > 0) result.push(...data.vertices.subarray(i, i + 12));
  }
  return result;
}
test("Projectile trails follow velocity in world space, release idle draws and free memory", () => {
  const rig = stage(),
    memory = new Memory();
  const fx = createCombatFX(rig.renderer, { memory });
  assert.ok(memory.usage().ram.used > 0);
  assert.ok(combatSurfaceWGSL.includes("s.opacity"));
  assert.ok(fx.batches.every((b) => b.pbr && b.transparent && b.castShadow === false));
  fx.step(scene());
  fx.update(eye, 0);
  assert.equal(rig.writes, 0);
  fx.step({ ...scene(0.05), projectiles: [{ position: [3, 2, 1], velocity: [12, 0, 0] }] });
  assert.equal(rig.writes, 0);
  fx.update(eye, 0.05);
  const v = vertices(fx, rig);
  const xs = v.filter((_, i) => i % 12 === 0);
  assert.ok(Math.max(...xs) > 3.05 && Math.min(...xs) < 2.6);
  assert.ok(fx.stats.quads > 0);
  assert.ok(rig.writes <= 2);
  fx.step(scene(0.1));
  fx.update(eye, 0.1);
  assert.equal(fx.stats.quads, 0);
  assert.equal(vertices(fx, rig).length, 0);
  fx.destroy();
  fx.destroy();
  assert.equal(memory.usage().ram.used, 0);
  assert.equal(rig.materials, 0);
  assert.equal(rig.data.size, 0);
  assert.throws(() => fx.update(eye, 0.12));
});
test("Telegraphs stop at the requested floor radius and rotate with a forward-facing arc", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  const point: [number, number, number] = [4, 1, 2];
  fx.step({
    ...scene(),
    warnings: [
      { kind: "sweep", position: point, yaw: Math.PI / 2, radius: 4, halfAngle: 0.71, phase: 0.6 },
    ],
  });
  point[0] = 32;
  fx.update(eye, 0);
  const v = vertices(fx, rig);
  assert.ok(v.length > 24);
  let forward = 0;
  for (let i = 0; i < v.length; i += 12) {
    const x = v[i] - 4,
      z = v[i + 2] - 2;
    assert.ok(v[i + 1] > 1 && v[i + 1] < 1.07);
    assert.ok(x >= 0 && Math.hypot(x, z) < 4.001);
    assert.ok(Math.abs(Math.atan2(z, x)) <= 0.711);
    forward = Math.max(forward, x);
  }
  assert.ok(forward > 3.99);
  fx.reset();
  assert.equal(vertices(fx, rig).length, 0);
  fx.destroy();
});
test("Impacts survive zero-draw simulation steps and rewind without retaining a future hit", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer, { groundY: 0.4 });
  function burst() {
    const p: [number, number, number] = [1, 1.2, 2];
    fx.step({ ...scene(0.4), hits: [{ kind: "block", position: p, direction: [0.6, 0, 0.7] }] });
    p[0] = 50;
    fx.step(scene(0.45));
    fx.update(eye, 0.45);
    const v = vertices(fx, rig);
    assert.ok(fx.stats.quads > 12);
    assert.ok(v.filter((_, i) => i % 12 === 0).every((x) => Math.abs(x - 1) < 2.5));
    return v;
  }
  const a = burst();
  fx.update(eye, 0.45);
  assert.deepEqual(vertices(fx, rig), a);
  fx.step(scene(0.01));
  fx.update(eye, 0.01);
  assert.equal(fx.stats.quads, 0);
  assert.deepEqual(burst(), a);
  fx.step(scene(1.8));
  fx.update(eye, 1.8);
  assert.equal(fx.stats.quads, 0);
  fx.destroy();
});
test("Lightning arcs and a slam burst leave short-lived floor cracks, independent of draw rate", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer, { groundY: 2 });
  fx.step({
    ...scene(),
    hits: [
      { kind: "slam", position: [0, 2.13, 0] },
      { kind: "lightning", position: [1, 2, 3], stage: 2 },
    ],
  });
  fx.update(eye, 0.071);
  const y = vertices(fx, rig).filter((_, i) => i % 12 === 1);
  assert.ok(Math.max(...y) > 8);
  assert.equal(fx.stats.discarded, 0);
  fx.step(scene(2.3));
  fx.update(eye, 2.3);
  const scars = vertices(fx, rig);
  assert.ok(scars.length > 300);
  assert.ok(scars.filter((_, i) => i % 12 === 1).every((y) => y >= 2 && y < 2.08));
  fx.step(scene(12));
  fx.update(eye, 12);
  assert.equal(fx.stats.quads, 0);
  fx.destroy();
});
test("Blade ribbons connect recent world-space tips without retaining old poses on reset", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  const tips: Vec3[] = [];
  for (let i = 0; i < 10; i++) {
    const v = scene(i / 60);
    v.hero.action = "attack1";
    v.hero.phase = 0.32 + 0.036 * i;
    v.hero.position = [-0.09 * i, 0, 1.28];
    tips.push(heroSockets(v.hero).tip);
    fx.step(v);
  }
  fx.update(eye, 0.15);
  const points = vertices(fx, rig);
  assert.ok(fx.stats.quads >= 12);
  for (const point of tips.slice(-5)) {
    let closest = Infinity;
    for (let i = 0; i < points.length; i += 12)
      closest = Math.min(
        closest,
        Math.hypot(points[i] - point[0], points[i + 1] - point[1], points[i + 2] - point[2]),
      );
    assert.ok(closest < 0.027, "ribbon misses a sampled sword tip");
  }
  fx.step(scene(0.43));
  fx.update(eye, 0.43);
  assert.equal(fx.stats.quads, 0);
  fx.destroy();
});
test("A hidden enemy drops its lightning and its trail immediately", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  for (let i = 0; i < 12; i++) {
    const v = scene(i / 60);
    const w = v.foes[5];
    w.visible = true;
    w.action = "sweep";
    w.phase = 0.36 + i * 0.023;
    w.stage = 2;
    fx.step(v);
  }
  fx.update(eye, 0.19);
  const v = vertices(fx, rig);
  assert.ok(fx.stats.quads > 50);
  assert.ok(v.filter((_, i) => i % 12 === 2).some((z) => z > 5.12));
  fx.step(scene(0.2));
  fx.update(eye, 0.2);
  assert.equal(fx.stats.quads, 0);
  fx.destroy();
});
test("Dodge leaves brief silhouettes along the actual path and never bridges a teleport", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  for (let i = 0; i < 13; i++) {
    const v = scene(i / 60);
    v.hero.action = "dodge";
    v.hero.phase = 0.18 + 0.046 * i;
    v.hero.position = [-0.16 * i, 0, 1.26];
    fx.step(v);
  }
  fx.update(eye, 0.2);
  const v = vertices(fx, rig);
  assert.ok(v.filter((_, i) => i % 12 === 0).some((x) => x > -1));
  assert.ok(v.filter((_, i) => i % 12 === 1).some((y) => y > 1.06));
  const w = scene(0.22);
  w.hero.action = "dodge";
  w.hero.phase = 0.72;
  w.hero.position = [15, 0, 1.26];
  fx.step(w);
  fx.update(eye, 0.22);
  assert.ok(
    vertices(fx, rig)
      .filter((_, i) => i % 12 === 0)
      .every((x) => x > 12),
  );
  fx.step(scene(0.58));
  fx.update(eye, 0.58);
  assert.equal(fx.stats.quads, 0);
  fx.destroy();
});
test("After defeat, debris recedes before the stable reward rays fade", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  fx.step({ ...scene(), hits: [{ kind: "death", position: [0, 0.78, 0], power: 2 }] });
  fx.update(eye, 1.04);
  const v = vertices(fx, rig);
  assert.ok(fx.stats.quads > 22);
  assert.ok(v.filter((_, i) => i % 12 === 1).some((y) => y > 1.81));
  fx.step({ ...scene(2), hits: [{ kind: "victory", position: [1, 0, -2] }] });
  fx.step(scene(4.3));
  fx.update(eye, 4.3);
  assert.ok(fx.stats.quads > 10);
  assert.ok(
    vertices(fx, rig)
      .filter((_, i) => i % 12 === 1)
      .some((y) => y > 2.67),
  );
  fx.step(scene(13));
  fx.update(eye, 13);
  assert.equal(fx.stats.quads, 0);
  fx.destroy();
});
test("Effect budgets have a fixed ceiling, roll back partial allocation and report dropped work", () => {
  const memory = new Memory();
  const budget = stage(1);
  assert.throws(() => createCombatFX(budget.renderer, { memory }), /mesh budget/);
  assert.equal(memory.usage().ram.used, 0);
  assert.equal(budget.materials, 0);
  assert.equal(budget.data.size, 0);
  const rig = stage(),
    fx = createCombatFX(rig.renderer, { memory });
  const peak = memory.usage().ram.used;
  fx.step({
    ...scene(),
    hits: Array.from({ length: 130 }, () => ({ kind: "hit" as const, position: zero, power: 3 })),
  });
  fx.update(eye, 0.065);
  assert.ok(fx.stats.quads <= fx.stats.capacity);
  assert.ok(fx.stats.discarded > 0);
  assert.ok(fx.stats.impacts <= 40);
  assert.equal(fx.stats.rejected, 90);
  assert.equal(peak, memory.usage().ram.used);
  fx.reset();
  assert.equal(fx.stats.impacts, 0);
  assert.equal(fx.stats.rejected, 0);
  fx.destroy();
});
test("Sweeping lightning grounds at the attacker's floor throughout the active arc", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer, { groundY: 1.65 });
  const v = scene(0.3);
  Object.assign(v.foes[5], {
    position: [0, 1.65, 0],
    visible: true,
    action: "sweep",
    phase: 0.446,
    stage: 2,
  });
  fx.step(v);
  fx.update(eye, 0.3);
  const ys = vertices(fx, rig).filter((_, i) => i % 12 === 1);
  assert.ok(Math.abs(Math.min(...ys) - 1.65) < 0.05);
  fx.destroy();
});
