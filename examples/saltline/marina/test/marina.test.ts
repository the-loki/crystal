import assert from "node:assert/strict";
import { test } from "node:test";
import type { Batch, MaterialOptions, MeshData } from "@crystal/renderer";
import { islets } from "../../islands.ts";
import { createMarina, seaHeight } from "../index.ts";
import { routes } from "../layout.ts";

function recorder() {
  const data: MeshData[] = [],
    materials: MaterialOptions[] = [];
  let count = 0;
  function handle() {
    count++;
    return {
      destroy() {
        count--;
      },
    };
  }
  return {
    data,
    materials,
    alive: () => count,
    createMesh(mesh: MeshData) {
      data.push(mesh);
      return handle();
    },
    createMaterial(options: MaterialOptions = {}) {
      materials.push(options);
      return { ...handle(), masked: false, maskRevision: 0, invalidateMask() {} };
    },
  };
}

function items(batches: readonly Batch[]) {
  return batches.flatMap((batch) => batch.instances);
}

test("Sea displacement is shared at the two pier stations and offshore", () => {
  for (const [x, z, t] of [
    [-316, 935, 0],
    [-237, 1530, 60],
    [-281, 563, 4.79],
  ]) {
    const expected =
      0.065 * Math.sin(0.31 * x + 0.13 * z + 0.88 * t) +
      0.05 * Math.sin(0.35 * z - 0.11 * x - 1.08 * t);
    assert.equal(seaHeight(x, z, t), expected);
  }
});

test("The marina joins both quays and the bridge yacht travels offshore", () => {
  const renderer = recorder(),
    marina = createMarina(renderer);
  for (const [x, z] of [
    [-316, 935],
    [-237, 1530],
  ]) {
    marina.update(0, [x, 6, z]);
    assert.ok(items(marina.batches).some(({ model: m }) => m[12] === x && m[14] === z));
  }
  marina.update(0, [-140, 24, 550]);
  const yacht = items(marina.batches).find((i) => i.motionId === "marina/yacht");
  assert.ok(yacht);
  const matrix = yacht.model;
  for (let t = 0; t < 540; t += 4.78) {
    marina.update(t, [-140, 24, 550]);
    assert.ok(matrix[12] < -258 && matrix[14] > 415 && matrix[14] < 743);
    assert.ok(Math.abs(matrix[13]) < 0.2);
  }
  marina.destroy();
  assert.equal(renderer.alive(), 0);
});

test("A time seek restores boat, bird and wake transforms without rebuilding resources", () => {
  const renderer = recorder(),
    marina = createMarina(renderer);
  const camera = [-185, 24, 600] as const;
  const state = (t: number) => {
    marina.update(t, camera);
    return items(marina.batches).map((i) => [i.motionId, ...i.model]);
  };
  const before = state(38.1),
    count = renderer.alive();
  assert.ok(
    marina.batches.some((b) => b.transparent && b.instances.length && b.castShadow === false),
  );
  const ids = before.map((a) => a[0]);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.some((id) => String(id).includes("wing")));
  assert.notDeepEqual(before, state(40));
  assert.deepEqual(before, state(38.1));
  assert.equal(renderer.alive(), count);
  marina.update(0, [3000, 0, -3578]);
  assert.equal(items(marina.batches).length, 0);
  marina.destroy();
  marina.destroy();
  assert.equal(renderer.alive(), 0);
  assert.throws(() => marina.update(1, camera));
});

test("Independent sailing orbits keep full hull clearance at every phase", () => {
  const marina = createMarina(recorder());
  const camera = [-265, 0, 899] as const;
  for (let i = 0; i <= 800; i++) {
    marina.update(i * 0.349, camera);
    const boats = items(marina.batches).filter(({ motionId }) =>
      /^marina\/(yacht|distant|runner|sloop)/.test(String(motionId)),
    );
    for (let j = 0; j < boats.length; j++)
      for (let k = 0; k < j; k++) {
        const a = boats[j].model,
          b = boats[k].model;
        const d = Math.hypot(a[12] - b[12], a[14] - b[14]);
        assert.ok(d > 25, `${boats[j].motionId} overlaps ${boats[k].motionId}`);
      }
  }
  marina.destroy();
});

test("Failures and shutdown reclaim all budgeted resources, including partial uploads", () => {
  const device = recorder();
  const limited = {
    ...device,
    createMesh(data: MeshData) {
      if (device.data.length === 7) throw RangeError("Marina budget exhausted");
      return device.createMesh(data);
    },
  };
  assert.throws(() => createMarina(limited), /budget exhausted/);
  assert.equal(device.alive(), 0);
  const marina = createMarina(device);
  assert.throws(() => marina.update(NaN, [0, 0, 0]));
  assert.ok(
    device.materials.every((m) => m.variant !== undefined && m.variant >= 320 && m.variant < 340),
  );
  assert.ok(marina.batches.length <= 14);
  for (const mesh of device.data) {
    assert.ok(mesh.vertices.every(Number.isFinite));
    assert.ok(mesh.indices.every((i) => i < mesh.vertices.length / 12));
  }
  marina.destroy();
  assert.equal(device.alive(), 0);
});

test("the full sailing circuits keep a hull and reef allowance around every island", () => {
  for (const lane of routes) {
    for (let i = 0; i < 720; i++) {
      const a = (i * Math.PI) / 360;
      const px = lane.x + lane.rx * Math.cos(a),
        pz = lane.z + lane.rz * Math.sin(a);
      for (const { x, z, rx, rz } of islets) {
        const r = Math.hypot((px - x) / rx, (pz - z) / rz);
        assert.ok(r > 1.25, `${lane.x},${lane.z} near ${x}, ${z} at angle ${a}`);
      }
    }
  }
});
