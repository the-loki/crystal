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
test("A sword burst pushes its jade shock front out to the chosen radius before the seal fades", () => {
  const rig = stage();
  const fx = createCombatFX(rig.renderer, { groundY: 0.31 });
  const p: [number, number, number] = [1, 0.33, 4];
  fx.step({ ...scene(1), hits: [{ kind: "burst", position: p, radius: 7.4 }] });
  p[0] = -34;
  function snapshot(t: number) {
    fx.update(eye, t);
    const v = vertices(fx, rig);
    let edge = 0,
      crest = 0,
      seal = 0,
      sky = 0;
    for (let i = 0; i < v.length; i += 12) {
      const d = Math.hypot(v[i] - 1, v[i + 2] - 4);
      const type = Math.floor(v[i + 6] / 4);
      if (type === 10) {
        assert.ok(v[i + 1] > 0.332 && v[i + 1] < 0.405);
        seal++;
      }
      if (type === 11) crest++;
      edge = Math.max(edge, d);
      sky = Math.max(sky, v[i + 1]);
    }
    assert.ok(edge <= 7.42);
    return { edge, seal, crest, sky, v };
  }
  const early = snapshot(1.043),
    mid = snapshot(1.173),
    late = snapshot(1.331);
  assert.ok(early.edge < mid.edge && mid.edge < late.edge && late.edge > 7.34);
  assert.ok(mid.seal >= 144 && mid.crest >= 108 && mid.sky > 1.231);
  assert.ok(fx.stats.quads < 620);
  assert.deepEqual(snapshot(1.173), mid);
  fx.step(scene(2.73));
  fx.update(eye, 2.73);
  assert.equal(fx.stats.quads, 0);
  fx.destroy();
});
test("The wind-up follows the player and releases the seal when interrupted, discharged or reset", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  function windup(t: number, x: number) {
    const v = scene(t);
    Object.assign(v.hero, { position: [x, 0.01, 3.1], action: "burst", phase: t });
    fx.step(v);
    fx.update(eye, t);
    const coords = vertices(fx, rig).filter((_, i) => i % 12 === 0);
    for (const c of coords) assert.ok(Math.abs(c - x) < 1.92);
    return coords;
  }
  assert.ok(windup(0.126, -3).length >= 60 * 4);
  assert.ok(windup(0.36, 2.09).length >= 60 * 4);
  fx.step(scene(0.4));
  fx.update(eye, 0.4);
  assert.equal(fx.stats.quads, 0);
  windup(0.44, 1);
  fx.reset();
  fx.update(eye, 0.46);
  assert.equal(fx.stats.quads, 0);
  assert.equal(windup(0.511, 1).length, 0);
  fx.destroy();
});
test("Flask motes converge toward the supplied chest position with a soft green glow", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  const p: Vec3 = [-0.35, 1.1, -1.84];
  fx.step({ ...scene(1), hits: [{ kind: "heal", position: p }] });
  function extent(t: number) {
    fx.update(eye, t);
    const v = vertices(fx, rig);
    let far = 0,
      green = 0;
    for (let i = 0; i < v.length; i += 12) {
      const d = Math.hypot(v[i] - p[0], v[i + 1] - p[1], v[i + 2] - p[2]);
      far = Math.max(far, d);
      if (v[i + 9] > v[i + 8] && v[i + 9] > v[i + 10]) green++;
    }
    assert.ok(green >= 24);
    return far;
  }
  const start = extent(1.135),
    mid = extent(1.52),
    end = extent(1.831);
  assert.ok(start > 1 && start > mid && mid > end && end < 0.75);
  fx.step(scene(2.5));
  fx.update(eye, 2.5);
  assert.equal(fx.stats.quads, 0);
  fx.destroy();
});
test("A parry splits into two gold and two jade rays in the weapon contact plane, followed by sparks", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  fx.step({ ...scene(0), hits: [{ kind: "parry", position: [0, 1.15, 0], direction: [3, 0, 0] }] });
  fx.update([4, 2, -0.1], 0.035);
  const v = vertices(fx, rig);
  const rays = new Set<string>();
  for (let i = 0; i < v.length; i += 12) {
    const dy = v[i + 1] - 1.15,
      dz = v[i + 2];
    if (Math.abs(v[i]) > 0.081 || Math.abs(dy) < 0.55 || Math.abs(dz) < 0.55) continue;
    rays.add([Math.sign(dy), Math.sign(dz), v[i + 8] > v[i + 9] ? "gold" : "jade"].join("/"));
  }
  assert.deepEqual([...rays].sort(), ["-1/-1/gold", "-1/1/jade", "1/-1/jade", "1/1/gold"]);
  const initial = fx.stats.quads;
  fx.update([4, 2, -0.1], 0.311);
  assert.ok(fx.stats.quads > 5 && fx.stats.quads < initial * 0.623);
  fx.update(eye, 0.84);
  assert.equal(fx.stats.quads, 0);
  fx.destroy();
});
test("Six rising sword tips follow the leading edge without displacing telegraphs or exceeding the shared pool", () => {
  const rig = stage(),
    memory = new Memory();
  const fx = createCombatFX(rig.renderer, { memory });
  const budget = memory.usage().ram.used;
  const v = scene();
  const warnings: CombatStep["warnings"] = [
    { kind: "lightning", position: [-4, 0, 2], radius: 2, phase: 0.41 },
    { kind: "strike", position: [3, 0, 0], radius: 3, phase: 0.81 },
  ];
  const projectiles = Array.from({ length: 8 }, () => ({ position: zero, velocity: eye }));
  fx.step({
    ...v,
    warnings,
    projectiles,
    hits: [
      { kind: "burst", position: [0, 0.02, 0], radius: 7.4 },
      { kind: "heal", position: [0, 1.1, 0] },
      { kind: "parry", position: [0, 1.15, 1] },
      ...Array.from({ length: 5 }, () => ({ kind: "hit" as const, position: eye })),
    ],
  });
  for (const t of [0.121, 0.175, 0.22]) {
    fx.update(eye, t);
    const points = vertices(fx, rig);
    const tips = new Set<number>();
    let telegraphs = 0;
    for (let i = 0; i < points.length; i += 12) {
      const u = points[i + 6];
      if (u === 44 && points[i + 1] > 1.04 && Math.hypot(points[i], points[i + 2]) > 4) {
        tips.add(Math.round(100 * Math.atan2(points[i], points[i + 2])));
      }
      if (u >= 16 && u < 24) telegraphs++;
    }
    assert.equal(tips.size, 6);
    assert.ok(telegraphs > 100);
    assert.ok(fx.stats.quads < fx.stats.capacity);
    assert.equal(fx.stats.discarded + fx.stats.omitted + fx.stats.rejected, 0);
    assert.equal(memory.usage().ram.used, budget);
  }
  fx.destroy();
  assert.equal(memory.usage().ram.used, 0);
});

test("aether crosses the shrine from the broken dial only while the warden unfolds", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  function depth(phase: number) {
    const v = scene(35 + phase);
    Object.assign(v.foes[5], {
      visible: true,
      position: [3, 2, 56],
      yaw: Math.PI,
      action: "awaken",
      phase,
      stage: 2,
    });
    fx.step(v);
    fx.update([0, 3, 42], v.time);
    assert.equal(fx.stats.discarded, 0);
    return vertices(fx, rig).filter((_, i) => i % 12 === 2);
  }
  assert.ok(depth(0.06).every((z) => z < 65));
  const middle = depth(0.53);
  assert.ok(middle.some((z) => z > 78));
  assert.ok(middle.some((z) => z > 66 && z < 70));
  assert.ok(depth(0.91).every((z) => z < 65));
  fx.destroy();
});

test("a second five-bolt storm fits over cooling fractures, a slam and a fading burst", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  const bolts = Array.from({ length: 5 }, (_, i) => ({
    kind: "lightning" as const,
    stage: 2 as const,
    position: [Math.sin(i) * 4.5, 0, Math.cos(i) * 4.5] as Vec3,
    radius: 2.65,
  }));
  fx.step({ ...scene(0), hits: bolts });
  fx.step({ ...scene(1.85), hits: [{ kind: "slam", position: zero, radius: 4.22 }] });
  fx.step({ ...scene(3.05), hits: [{ kind: "burst", position: zero, radius: 7.4 }] });
  const sample = scene(3.8);
  Object.assign(sample.foes[5], { visible: true, action: "storm", phase: 0.65, stage: 2 });
  for (let j = 12; j > 0; j--) {
    const roll = scene(3.8 - j / 60);
    roll.hero.action = "dodge";
    roll.hero.phase = (13 - j) / 30;
    roll.hero.position = [0, 0, -j * 0.13];
    fx.step(roll);
  }
  fx.step({ ...sample, hits: bolts, warnings: bolts.map((b) => ({ ...b, phase: 1 })) });
  for (let i = 0; i < 25; i++) {
    fx.update(eye, 3.8 + i / 60);
    assert.equal(fx.stats.discarded + fx.stats.omitted, 0);
  }
  fx.destroy();
});

test("the electrical flash lights the impact site, fades and is released on rewind", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer, { groundY: 3 });
  fx.step({ ...scene(4), hits: [{ kind: "lightning", position: [2, 3, 4], stage: 2 }] });
  const [strike] = fx.update(eye, 4);
  assert.ok(strike && strike.position[0] === 2 && strike.position[2] === 4);
  assert.ok(strike.position[1] > 3 && strike.position[1] < 5);
  const [tail] = fx.update(eye, 4.21);
  assert.ok(tail.intensity > 0 && tail.intensity < strike.intensity);
  assert.equal(fx.update(eye, 4.8).length, 0);
  fx.step(scene(1));
  assert.equal(fx.update(eye, 1).length, 0);
  fx.destroy();
});

test("a lightning channel cools without jumping sideways between adjacent frames", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  fx.step({ ...scene(), hits: [{ kind: "lightning", position: zero, stage: 2 }] });
  function path(t: number) {
    fx.update(eye, t);
    const v = vertices(fx, rig),
      points: Vec3[] = [];
    for (let i = 0; i < v.length; i += 12)
      if (v[i + 1] > 5) points.push([v[i], v[i + 1], v[i + 2]]);
    return points;
  }
  const before = path(0.062),
    after = path(0.063);
  assert.ok(before.length > 20);
  assert.equal(before.length, after.length);
  for (let i = 0; i < before.length; i++) {
    const [x, y, z] = before[i],
      v = after[i];
    assert.ok(Math.hypot(x - v[0], y - v[1], z - v[2]) < 0.1);
  }
  fx.destroy();
});

test("the released light rises from the fallen Warden and returns to the dial", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  fx.step({ ...scene(2), hits: [{ kind: "victory", position: [1.12, 1.6, 69.8] }] });
  const from = fx.update(eye, 2.43);
  const at = fx.update(eye, 3.21);
  assert.ok(from.length >= 2 && at.length >= 2);
  const peak = (lights: typeof at) => Math.max(...lights.map((l) => l.position[1]));
  assert.ok(peak(at) > peak(from) + 3);
  assert.ok(Math.abs(peak(at) - 10.82) < 1e-5);
  const data = vertices(fx, rig);
  assert.ok(data.filter((_, i) => i % 12 === 1).some((y) => y > 11));
  assert.equal(fx.stats.discarded, 0);
  assert.deepEqual(fx.update(eye, 3.21), at);
  assert.deepEqual(vertices(fx, rig), data);
  assert.deepEqual(fx.update(eye, 4.22), []);
  fx.destroy();
});

test("the victory pulse cools all active storm fractures before the results cut", () => {
  const rig = stage(),
    fx = createCombatFX(rig.renderer);
  fx.step({
    ...scene(1),
    hits: [
      { kind: "slam", position: zero },
      { kind: "lightning", position: zero },
    ],
  });
  fx.step({ ...scene(2), hits: [{ kind: "victory", position: [1, 1.6, 70] }] });
  assert.equal(fx.stats.impacts, 3);
  fx.step(scene(3.26));
  assert.equal(fx.stats.impacts, 1);
  fx.destroy();
});
