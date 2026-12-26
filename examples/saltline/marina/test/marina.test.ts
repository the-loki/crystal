import assert from "node:assert/strict";
import { test } from "node:test";
import type { Batch, MaterialOptions, MeshData } from "@crystal/renderer";
import { islandElevation, islets } from "../../islands.ts";
import { distanceToRoad, halfWidth, station, trackPosition } from "../../road.ts";
import { createMarina, seaHeight } from "../index.ts";
import { birds, routes } from "../layout.ts";
import { finishes } from "../model.ts";
import { Fleet } from "../motion.ts";
import { regattaFlagship } from "../regatta.ts";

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

test("Gulls still pass overhead as the chase camera leaves the gallery", () => {
  const gulls = new Fleet();
  birds(gulls, new Fleet());
  const eye = trackPosition(1401, 2, 2.45);
  gulls.update(2037 / 60, eye);
  const closest = Math.min(
    ...gulls.visible.map(({ model: m }) =>
      Math.hypot(m[12] - eye[0], m[13] - eye[1], m[14] - eye[2]),
    ),
  );
  assert.ok(closest > 6 && closest < 15, `Nearest gull was ${closest} m from the camera`);
});

test("A low glide clears the elevated camera across the banked road", () => {
  const gulls = new Fleet();
  birds(gulls, new Fleet());
  const bounds = new Map<string, { low: number; deck: number }>();
  // Horizontal and vertical cycles drift apart. Compare the extremes independently.
  for (const d of [210, 680, 1120, 1580]) {
    const eye = trackPosition(d, 0, 2.45);
    for (let t = 0; t < 60; t += 0.125) {
      gulls.update(t, eye);
      for (const { model: m, motionId } of gulls.visible) {
        const id = String(motionId);
        const range = bounds.get(id) ?? { low: Infinity, deck: -Infinity };
        range.low = Math.min(range.low, m[13]);
        const p = [m[12], m[13], m[14]] as const;
        const s = station(p),
          lane = distanceToRoad(p, s);
        if (Math.abs(lane) <= halfWidth + 1.5)
          range.deck = Math.max(range.deck, trackPosition(s, lane)[1]);
        bounds.set(id, range);
      }
    }
  }
  // Allow for the 6.51 m camera ceiling, 1.5 m wing reach and road slope.
  for (const [id, { low, deck }] of bounds)
    assert.ok(low - deck >= 9.5, `${id} only clears the deck by ${low - deck} m`);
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

test("the swell field follows the actual rotating hulls, stays in budget and clears after a seek", () => {
  const fleet = createMarina(recorder());
  fleet.update(23, [-264, 40, 594]);
  const data = fleet.waterlines;
  assert.ok(data instanceof Float32Array);
  assert.equal(data[0], 23);
  assert.ok(data[1] > 0 && data[1] <= 12);
  const m = items(fleet.batches).find(({ motionId }) => motionId === "marina/yacht")?.model;
  assert.ok(m);
  assert.deepEqual([data[4], data[5]], [m[12], m[14]]);
  assert.ok(Math.abs(data[6] * m[8] + data[7] * m[10] - 1) < 1e-4);
  assert.deepEqual([Math.round(data[8] * 100), Math.round(data[9] * 100)], [2100, 431]);
  assert.ok(data[10] > 0.92);
  const recorded = data.slice(0, data[1] * 8 + 4);
  fleet.update(0, [1700, 244, -591]);
  assert.equal(fleet.waterlines, data);
  assert.equal(data[1], 0);
  fleet.update(23, [-264, 40, 594]);
  assert.deepEqual(data.slice(0, recorded.length), recorded);
  fleet.destroy();
});

test("three wing masts frame the finishing bay without grounding the hull or the escort boats", () => {
  const device = recorder(),
    fleet = createMarina(device);
  const eye = trackPosition(2003, -0.25, 2.12);
  for (const t of [0, 9, 28, 47, 70, 117]) {
    fleet.update(t, eye);
    const group = items(fleet.batches).filter((i) =>
      String(i.motionId).startsWith("marina/regatta/"),
    );
    const yacht = group.find((i) => i.motionId === "marina/regatta/flag");
    assert.ok(yacht);
    assert.ok(group.length >= 5);
    const m = yacht.model;
    assert.ok(Math.abs(m[13] - seaHeight(m[12], m[14], t)) < 1e-4);
    for (const boat of group) {
      const b = boat.model;
      const isLead = b === m;
      if (!isLead) assert.ok(Math.hypot(m[12] - b[12], m[14] - b[14]) > 56);
      for (const x of [-1, 0, 1])
        for (const z of [-1, 0, 1]) {
          const px = b[12] + x * b[0] * 8 + z * b[8] * (isLead ? 35 : 12);
          const pz = b[14] + x * b[2] * 8 + z * b[10] * (isLead ? 35 : 12);
          for (const island of islets)
            assert.ok(islandElevation(island, px, pz) < -1.6, "regatta ran aground");
        }
    }
    const index = fleet.batches.findIndex((row) => row.instances.includes(yacht));
    const mesh = device.data[index];
    assert.ok(mesh.indices.length / 3 < 20000);
    const mast = new Set<number>();
    for (let k = 0; k < mesh.vertices.length; k += 12) {
      const [, y, z] = mesh.vertices.subarray(k, k + 3);
      if (y > 32) mast.add(Math.sign(Math.trunc(z / 10)));
      assert.ok(y < 54 && Math.abs(z) < 36);
    }
    assert.equal(mast.size, 3);
  }
  fleet.destroy();
  assert.equal(device.alive(), 0);
});

test("the regatta crest uses one continuous vertical coordinate across all five cloth panels", () => {
  const m = regattaFlagship();
  for (const kind of [finishes.aft, finishes.main, finishes.fore]) {
    const panels = new Set<number>();
    for (let i = 0; i < m.vertices.length; i += 12) {
      const u = m.vertices[i + 6] - 2 * kind;
      if (!(u >= 0 && u <= 1)) continue;
      const v = m.vertices[i + 7];
      assert.ok(v > 0 && v < 1);
      panels.add(Math.floor(v * 5));
    }
    assert.equal(panels.size, 5);
  }
});
