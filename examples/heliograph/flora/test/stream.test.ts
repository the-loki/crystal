import assert from "node:assert/strict";
import { test } from "node:test";
import type { Batch, MaterialOptions, Mesh, MeshData, Vec3 } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { createFlora } from "../index.ts";

function port(stop = Infinity) {
  const data = new Map<Mesh, MeshData>(),
    variants: number[] = [];
  let live = 0;
  function make() {
    if (live === stop) throw Error("upload");
    live++;
    return {
      destroy() {
        live--;
      },
    };
  }
  return {
    data,
    variants,
    count: () => live,
    createMesh(raw: MeshData) {
      const m = make();
      data.set(m, raw);
      return m;
    },
    createMaterial({ variant = 0 }: MaterialOptions = {}) {
      variants.push(variant);
      return { ...make(), masked: false, maskRevision: 0, invalidateMask() {} };
    },
  };
}
const green: Vec3 = [-1234, 16, 4560];
function snapshot(batches: readonly Batch[], shadow: boolean) {
  return batches
    .filter((row) => !!row.shadowOnly === shadow)
    .flatMap((row) => row.instances.map((i) => [i.motionId, ...i.model]));
}

test("wind bends crowns without changing their roots, VSM proxy revisions or fixed-time replay", () => {
  const renderer = port();
  let samples = 0;
  const site = createFlora(
    renderer,
    () => {
      samples++;
      return 12;
    },
    (x, z, r) => x + r < -1210 || z - r > 4590,
  );
  const first = site.update(green, 0);
  const initial = site.inspect();
  const visible = snapshot(first, false),
    shadows = snapshot(first, true);
  assert.ok(visible.length > 100 && shadows.length > 10);
  assert.ok(
    first.every((row) =>
      row.shadowOnly ? row.castShadow && row.revision !== undefined : !row.castShadow,
    ),
  );
  assert.ok(visible.every((v) => Number(v[13]) < -1210 || Number(v[15]) > 4590));
  const builds = samples;
  const revisions = first.filter((b) => b.shadowOnly).map((b) => b.revision);
  const second = site.update(green, 2);
  assert.equal(samples, builds);
  const now = snapshot(second, false);
  assert.notDeepEqual(now, visible);
  assert.deepEqual(
    now.map((m) => m.slice(13)),
    visible.map((m) => m.slice(13)),
  );
  assert.deepEqual(snapshot(second, true), shadows);
  assert.deepEqual(
    second.filter((b) => b.shadowOnly).map((b) => b.revision),
    revisions,
  );
  site.update(green, 0);
  assert.deepEqual(snapshot(first, false), visible);
  assert.ok(initial.meshBytes < 12 * 1024 ** 2 && initial.batches <= 36);
  assert.ok(renderer.variants.every((v) => v >= 1900 && v < 1950));
  site.destroy();
  site.destroy();
  assert.equal(renderer.count(), 0);
  assert.equal(site.inspect().tiles, 0);
  assert.throws(() => site.update(green, 0), /closed/);
});
test("streaming evicts old tiles after a warp and reproduces visible plants without duplicate motion IDs", () => {
  const port0 = port(),
    site = createFlora(
      port0,
      () => 814,
      () => true,
    );
  const initial = site.update([1140, 976, 9640], 31);
  const raw = snapshot(initial, false).sort((a, b) => Number(a[0]) - Number(b[0]));
  const builds = port0.data.size;
  for (let i = 0; i < 24; i++) {
    const batches = site.update([i * 187 - 1232, 833, 4210 - i * 362], i);
    const ids = batches.flatMap((b) => b.instances.map((v) => v.motionId));
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(site.inspect().tiles < 864);
  }
  const next = site.update([1140, 976, 9640], 31);
  assert.deepEqual(
    snapshot(next, false).sort((a, b) => Number(a[0]) - Number(b[0])),
    raw,
  );
  assert.equal(port0.data.size, builds);
  assert.throws(() => site.update([0, NaN, 0], 0), /camera/);
  assert.throws(() => site.update([0, 1, 0], NaN), /camera/);
  assert.equal(site.update([0, 5800, 0], 2).length, 0);
  site.destroy();
});
test("excluded land emits no draws and a partial model upload releases its resources", () => {
  const renderer = port();
  const site = createFlora(
    renderer,
    () => 11,
    () => false,
  );
  assert.equal(site.update(green, 0).length, 0);
  site.destroy();
  const failed = port(10);
  assert.throws(
    () =>
      createFlora(
        failed,
        () => 11,
        () => true,
      ),
    /upload/,
  );
  assert.equal(failed.count(), 0);
});

test("contact shade follows the local slope while tiny vegetation bends", () => {
  const p = port();
  const ground = (x: number, z: number) => 492 + 0.18 * (x - 1140) - 0.071 * (z - 9640);
  const site = createFlora(p, ground, () => true);
  const list = site.update([1140, 494, 9640], 21);
  const shade = list.find((row) => row.transparent);
  assert.ok(shade && shade.castShadow === false && shade.instances.length);
  for (const { model: m } of shade.instances) {
    const x = m[12],
      z = m[14];
    const lift = m[13] - ground(x, z);
    assert.ok(lift > 0.003 && lift < 0.09);
    assert.ok(Math.abs(m[1] - 0.18 * m[0]) < 0.0001 && Math.abs(m[9] + 0.071 * m[10]) < 0.0001);
  }
  site.destroy();
});

test("a short pass through a grove keeps the shadow page inputs fixed while the camera changes detail levels", () => {
  const site = createFlora(
    port(),
    () => 722,
    () => true,
  );
  const start: Vec3 = [1170, 741, 9568];
  const initial = site.update(start, 1);
  const proxies = snapshot(initial, true);
  const revisions = initial.filter((b) => b.shadowOnly).map((b) => b.revision);
  assert.ok(proxies.length > 64);
  const changed = site.update([1172, 745, 9586], 2);
  assert.deepEqual(
    changed.filter((b) => b.shadowOnly).map((b) => b.revision),
    revisions,
  );
  assert.deepEqual(snapshot(changed, true), proxies);
  assert.ok(site.inspect().shadows < 2400);
  site.destroy();
});

test("a shadow refresh only repacks departing and overflowing tree slots", () => {
  const site = createFlora(
    port(),
    () => 750,
    () => true,
  );
  const before = site
    .update([1168, 770, 9600], 31)
    .filter((row) => row.shadowOnly)
    .map((row) => ({ row, ids: row.instances.map((v) => v.motionId) }));
  const next = site.update([1168, 770, 9670], 32);
  let kept = 0;
  for (const { row, ids } of before) {
    if (!next.includes(row)) continue;
    const current = new Set(row.instances.map((v) => v.motionId));
    for (let j = 0; j < Math.min(ids.length, row.instances.length); j++) {
      if (!current.has(ids[j])) continue;
      assert.equal(row.instances[j].motionId, ids[j]);
      kept++;
    }
  }
  assert.ok(kept > 60);
  site.destroy();
});

test("plot transforms stay in budget, evict at altitude, tolerate pressure and release on disposal", () => {
  const memory = new Memory({ ram: 15 * 1024 ** 2 });
  const site = createFlora(
    port(),
    () => 805,
    () => true,
    memory,
  );
  site.update([1170, 817, 9532], 3);
  const active = site.inspect();
  assert.ok(active.ram > 0 && memory.status().ram.used === active.ram);
  assert.equal(active.ram, active.plants * 3 * 16 * 4);
  site.update([2574, 5771, -2200], 7);
  assert.equal(memory.status().ram.used, 0);
  assert.equal(site.inspect().ram, 0);
  const held = memory.reserve("scenery", { ram: 15 * 1024 ** 2 - 17 });
  assert.equal(site.update([1170, 817, 9532], 11).length, 0);
  assert.ok(site.inspect().blocked > 0);
  held.release();
  assert.ok(site.update([1170, 817, 9532], 12).length);
  assert.equal(site.inspect().blocked, 0);
  assert.ok(site.inspect().shadows > 0);
  site.destroy();
  assert.equal(memory.status().count, 0);
});

test("bent palm silhouettes stay on the same side of the stem beyond the second detail band", () => {
  const renderer = port();
  const site = createFlora(
    renderer,
    () => 12,
    () => true,
  );
  function palmCenters(eye: Vec3) {
    const positions = new Map<number, number>();
    for (const row of site.update(eye, 0)) {
      if (row.shadowOnly || row.transparent) continue;
      const data = renderer.data.get(row.mesh);
      if (!data) continue;
      const v = data.vertices;
      let sum = 0,
        n = 0;
      for (let i = 0; i < v.length; i += 12) {
        if (v[i + 1] <= 0.58 || v[i + 11] < 0.594 || (v[i + 11] > 0.611 && v[i + 11] < 0.995))
          continue;
        n++;
        sum += v[i];
      }
      if (!n) continue;
      for (const plant of row.instances) {
        if (typeof plant.motionId === "number" && plant.model[5] > 8)
          positions.set(plant.motionId, sum / n);
      }
    }
    return positions;
  }
  const near = palmCenters(green);
  const far = palmCenters([-1234, 26, 5064]);
  let tested = 0;
  for (const [id, x] of near) {
    const y = far.get(id);
    if (y === undefined || x > -0.045) continue;
    tested++;
    assert.ok(Math.abs(y - x) < 0.09, `${id}: ${x} => ${y}`);
  }
  assert.ok(tested > 6);
  site.destroy();
});
