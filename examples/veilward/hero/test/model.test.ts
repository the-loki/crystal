import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { DynamicMesh, Mesh, MeshData, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { createHero, heroSockets, heroSurfaceWGSL } from "../index.ts";

function stage(fail = Infinity) {
  const meshes = new Map<Mesh, MeshData>();
  let active = 0,
    uploads = 0;
  function upload(data: MeshData) {
    if (meshes.size === fail) throw new Error("budget");
    const mesh: Mesh = {
      destroy() {
        meshes.delete(mesh);
      },
    };
    meshes.set(mesh, data);
    return mesh;
  }
  const renderer: Pick<Renderer, "createMesh" | "createMaterial" | "createDynamicMesh"> = {
    createMesh: upload,
    createDynamicMesh(data) {
      const mesh = upload(data);
      return Object.assign(mesh, {
        write(vertices: Float32Array) {
          assert.equal(vertices.length, data.vertices.length);
          assert.ok(vertices.every(Number.isFinite));
          uploads++;
        },
      }) as DynamicMesh;
    },
    createMaterial(options = {}) {
      assert.ok(options.variant && options.variant >= 400 && options.variant < 500);
      active++;
      return {
        destroy() {
          active--;
        },
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
      };
    },
  };
  return {
    meshes,
    renderer,
    get active() {
      return active;
    },
    get uploads() {
      return uploads;
    },
  };
}

test("Joint meshes and animated cloth retain anatomical scale and have a bounded draw count", () => {
  const test = stage();
  const hero = createHero(test.renderer);
  const stance = { position: [0, 0, 0] as Vec3, yaw: 0, time: 0 };
  assert.deepEqual(hero.update(stance), heroSockets(stance));
  assert.ok(hero.batches.length <= 24);
  assert.ok(heroSurfaceWGSL.includes("materialVariant"));
  let low = Infinity,
    high = -Infinity,
    triangles = 0;
  for (const { mesh, instances, pbr, surface } of hero.batches) {
    assert.ok(pbr && surface === "custom");
    const data = test.meshes.get(mesh);
    assert.ok(data);
    assert.ok(data.vertices.every(Number.isFinite));
    for (const { model } of instances) {
      triangles += data.indices.length / 3;
      for (let i = 0; i < data.vertices.length; i += 12) {
        const v = data.vertices;
        const p = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        low = Math.min(low, p[1]);
        high = Math.max(high, p[1]);
        const length = Math.hypot(v[i + 3], v[i + 4], v[i + 5]);
        assert.ok(Math.abs(length - 1) < 0.0001);
      }
    }
  }
  assert.ok(Math.abs(low) < 0.012, `sole ${low}`);
  assert.ok(high > 1.815 && high < 1.918, `crown ${high}`);
  assert.equal(hero.stats.triangles, triangles);
  assert.ok(triangles >= 100000 && triangles <= 450000, `triangles ${triangles}`);
  const before = test.uploads;
  const action = { ...stance, time: 1, speed: 5.7 };
  assert.deepEqual(hero.update(action), heroSockets(action));
  assert.ok(test.uploads > before);
  hero.destroy();
  hero.destroy();
  assert.equal(test.active, 0);
  assert.equal(test.meshes.size, 0);
  assert.throws(() => hero.update(stance));
});

test("Allocation failure disposes completed armor and material uploads", () => {
  const test = stage(3);
  assert.throws(() => createHero(test.renderer), /budget/);
  assert.equal(test.active, 0);
  assert.equal(test.meshes.size, 0);
});

test("Mantle settles below its clasp without stretching through a dash or running cycle", () => {
  const test = stage();
  const hero = createHero(test.renderer);
  for (const action of [
    "guard",
    "parry",
    "burst",
    "heal",
    "dodge",
    "run",
    "jump",
    "attack1",
    "attack2",
    "attack3",
  ] as const) {
    const input = { position: [0, 0, 0] as const, yaw: 0, time: 0.54, action, phase: 0.54 };
    const pose = hero.update(input);
    assert.deepEqual(pose, heroSockets(input));
    const batch = hero.batches[hero.batches.length - 1];
    const cloth = test.meshes.get(batch.mesh)?.vertices;
    assert.ok(cloth);
    let low = Infinity,
      high = -Infinity;
    for (let i = 0; i < cloth.length; i += 12) {
      const [, y] = transformPoint(batch.instances[0].model, [
        cloth[i],
        cloth[i + 1],
        cloth[i + 2],
      ]);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    assert.ok(low > 0.022 && low < pose.chest[1] - 0.29, `${action} hem ${low}`);
    assert.ok(high < pose.chest[1] + 0.46, `${action} clasp ${high}`);
  }
  hero.destroy();
});

test("Cloth vertices respect the host RAM budget even when a later upload fails", () => {
  const test = stage();
  const memory = new Memory({ ram: 100000 });
  const hero = createHero(test.renderer, memory);
  assert.equal(memory.usage().ram.used, hero.stats.clothBytes);
  assert.throws(() => createHero(test.renderer, memory));
  hero.destroy();
  assert.equal(memory.status().count, 0);
  assert.equal(test.meshes.size, 0);
  assert.equal(test.active, 0);
  const failed = stage(3);
  assert.throws(() => createHero(failed.renderer, memory), /budget/);
  assert.equal(memory.status().count, 0);
});

test("Burst carries the hem outward after launch and returns to the standing cloth after landing", () => {
  const test = stage();
  const hero = createHero(test.renderer);
  try {
    const last = hero.batches.at(-1);
    assert.ok(last);
    const cloth = test.meshes.get(last.mesh)?.vertices;
    assert.ok(cloth);
    const sample = (phase: number) => {
      const input = {
        position: [0, 0, 0] as const,
        yaw: 0,
        time: 0.65,
        action: "burst" as const,
        phase,
      };
      assert.deepEqual(hero.update(input), heroSockets(input));
      const i = (40 * 33 + 16) * 12;
      return [cloth[i], cloth[i + 1], cloth[i + 2]] as const;
    };
    assert.deepEqual(sample(0), sample(1));
    const [x, y] = sample(0.51);
    assert.ok(x > 0.673 && y > 0.974, `Swing ${x} ${y}`);
  } finally {
    hero.destroy();
  }
});

test("the lifted blade carries the wave from the guard to the point and resets on replay", () => {
  const t = stage();
  const hero = createHero(t.renderer);
  const actor = { position: [0, 0, 0] as Vec3, yaw: 0, time: 0 };
  function lit(phase: number) {
    hero.update({ ...actor, action: "victory", phase });
    const pieces = hero.batches.flatMap((b) => b.instances).filter((i) => i.parameter);
    assert.equal(pieces.length, 1);
    assert.match(String(pieces[0].motionId), /blade/);
    return pieces[0].parameter;
  }
  assert.equal(lit(0.4), 0.4);
  assert.equal(lit(0.97), 0.97);
  hero.update(actor);
  assert.ok(hero.batches.every((b) => b.instances.every((i) => !i.parameter)));
  hero.destroy();
});

test("the fallen knight's scabbard clears the paving and the sword settles against it", () => {
  const stageData = stage();
  const knight = createHero(stageData.renderer);
  try {
    for (let tick = 0; tick <= 63; tick++) {
      const { tip, grip } = knight.update({
        position: [0, 0, 0],
        yaw: 0.69,
        action: "down",
        phase: tick / 63,
        time: tick / 60,
      });
      for (const {
        mesh,
        instances: [{ model, motionId }],
      } of knight.batches) {
        const data = stageData.meshes.get(mesh);
        assert.ok(data);
        const v = data.vertices;
        let low = Infinity;
        for (let i = 0; i < v.length; i += 12)
          low = Math.min(
            low,
            model[1] * v[i] + model[5] * v[i + 1] + model[9] * v[i + 2] + model[13],
          );
        assert.ok(low > -0.007, JSON.stringify({ tick, motionId, low }));
      }
      if (tick === 63) {
        assert.ok(tip[1] > 0.004 && tip[1] < 0.053, JSON.stringify(tip));
        assert.ok(grip[1] < 0.128, JSON.stringify(grip));
      }
    }
  } finally {
    knight.destroy();
  }
});
