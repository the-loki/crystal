import assert from "node:assert/strict";
import { test } from "node:test";
import type { Batch, MaterialOptions, Mesh, MeshData } from "@crystal/renderer";
import { assertDistinctFaces } from "../../test/faces.ts";
import { createQuarry, quarryHeight, quarrySite } from "../index.ts";

function recorder(failOn = Infinity) {
  const meshes = new Map<Mesh, MeshData>();
  const variants: number[] = [];
  let live = 0;
  function handle() {
    if (live + 1 === failOn) throw Error("Quarry upload failed");
    live++;
    return {
      destroy() {
        live--;
      },
    };
  }
  return {
    meshes,
    variants,
    live: () => live,
    createMesh(data: MeshData) {
      const mesh = handle();
      meshes.set(mesh, data);
      return mesh;
    },
    createMaterial({ variant = 0 }: MaterialOptions = {}) {
      variants.push(variant);
      return { ...handle(), masked: false, maskRevision: 0, invalidateMask() {} };
    },
  };
}

const [cx, cy, cz] = quarrySite;

test("the pit retires partial uploads and rejects invalid heights", () => {
  const port = recorder(3);
  assert.throws(() => createQuarry(port, quarryHeight), /Quarry upload failed/);
  assert.equal(port.live(), 0);
  const bad = recorder();
  assert.throws(() => createQuarry(bad, () => Number.NaN), /height/);
  assert.equal(bad.live(), 0);
});

function inventory(rows: readonly Batch[], meshes: Map<Mesh, MeshData>) {
  let instances = 0,
    triangles = 0;
  for (const batch of rows) {
    const data = meshes.get(batch.mesh);
    assert.ok(data && batch.instances.length > 0);
    instances += batch.instances.length;
    triangles += (data.indices.length * batch.instances.length) / 3;
    for (const instance of batch.instances) assert.ok(instance.model.every(Number.isFinite));
  }
  return { instances, triangles, batches: rows.length };
}

test("the mine retains major silhouettes at altitude and retires fine detail in two steps", () => {
  const port = recorder();
  const pit = createQuarry(port, quarryHeight);
  let bytes = 0;
  for (const data of port.meshes.values()) {
    const v = data.vertices;
    assert.ok(v.length % 12 === 0 && v.every(Number.isFinite));
    assert.ok(data.indices.every((i) => i < v.length / 12));
    for (let i = 0; i < v.length; i += 12)
      assert.ok(Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1) < 0.002);
    bytes += v.byteLength + data.indices.byteLength;
  }
  const detail = [270, 3200, 8800, 36000].map((altitude) => {
    const list = pit.update([cx, cy + altitude, cz], 8.25, 0.2);
    const count = inventory(list, port.meshes);
    assert.deepEqual(pit.inspect(), {
      ...count,
      bytes,
      meshes: port.meshes.size,
      materials: port.variants.length,
    });
    return count;
  });
  const [near, mid, far, away] = detail;
  assert.ok(near.triangles > mid.triangles && mid.triangles > far.triangles && far.triangles > 0);
  assert.equal(away.triangles, 0);
  assert.ok(port.variants.length > 0 && port.variants.every((v) => v >= 1300 && v < 1400));
  assert.ok(bytes < 32 * 1024 * 1024 && near.batches < 80 && near.triangles < 1_400_000);
  pit.destroy();
  pit.destroy();
  assert.equal(port.live(), 0);
  assert.equal(pit.inspect().bytes, 0);
  assert.throws(() => pit.update(quarrySite, 0, 0), /released/);
});

test("the great excavator wheel spins on a fixed axle and can be rewound", () => {
  const port = recorder();
  const pit = createQuarry(port, quarryHeight);
  const snapshot = (time: number) => {
    const rows = pit.update([cx, cy + 30, cz], time, 0.4);
    const wheel = rows
      .flatMap((b) => b.instances)
      .find(
        (i) =>
          Math.abs(i.model[12] - cx - 138) < 7 &&
          Math.abs(i.model[13] - cy - 65) < 7 &&
          Math.abs(i.model[14] - cz + 130) < 7,
      );
    assert.ok(wheel);
    return wheel.model.slice();
  };
  const before = snapshot(0),
    rotated = snapshot(2.5);
  assert.notDeepEqual(rotated, before);
  assert.deepEqual(rotated.slice(12), before.slice(12));
  assert.deepEqual(snapshot(0), before);
  pit.destroy();
});

test("the six crawler shoes in the receiving pit have clearance between running gears", () => {
  const port = recorder();
  const pit = createQuarry(port, quarryHeight);
  const rows = pit.update(quarrySite, 0, 0);
  const train = rows.find(
    (batch) =>
      batch.instances.filter((i) => Math.hypot(i.model[12] - cx + 107, i.model[14] - cz + 187) < 63)
        .length === 6,
  );
  assert.ok(train);
  const track = port.meshes.get(train.mesh);
  assert.ok(track);
  let length = 0,
    contact = Infinity;
  for (let i = 0; i < track.vertices.length; i += 12) {
    length = Math.max(length, Math.abs(track.vertices[i]));
    contact = Math.min(contact, track.vertices[i + 1]);
  }
  assert.ok(length > 17 && length < 20.9 && Math.abs(contact) < 0.025);
  pit.destroy();
});

test("the paired head sheaves rotate about independent cable pivots at full scale", () => {
  const port = recorder();
  const pit = createQuarry(port, quarryHeight);
  const head = (t: number) =>
    pit
      .update(quarrySite, t, 0)
      .flatMap((row) => row.instances)
      .filter(
        ({ model: m }) =>
          Math.abs(m[13] - cy - 171) < 1 && Math.hypot(m[12] - cx + 97, m[14] - cz + 184) < 30,
      )
      .map((i) => i.model.slice());
  const start = head(0),
    next = head(1);
  assert.equal(start.length, 2);
  for (let i = 0; i < 2; i++) {
    assert.notDeepEqual(next[i], start[i]);
    assert.deepEqual(next[i].slice(12), start[i].slice(12));
  }
  pit.destroy();
});

test("both tail codes are seated on the counterweight clear of the ladder and warning paint", async () => {
  const { outlets } = await import("../decks.ts");
  const { chalk } = await import("../draft.ts");
  const mesh = outlets();
  for (const side of [-1, 1]) {
    let count = 0;
    const v = mesh.vertices;
    for (let i = 0; i < v.length; i += 12) {
      if (
        v[i] > -133 ||
        v[i + 1] < 58 ||
        v[i + 1] > 75 ||
        side * v[i + 2] < 29.3 ||
        Math.abs(v[i + 8] - chalk[0]) > 0.001
      )
        continue;
      assert.ok(v[i] >= -193 && v[i] <= -172 && side * v[i + 2] <= 29.73);
      count++;
    }
    assert.ok(count > 200);
  }
});

test("opposing trucks stay on the inclined lanes with body, load and turning axles sharing a pose", () => {
  const port = recorder();
  const pit = createQuarry(port, quarryHeight);
  const snapshot = (time: number) => {
    const rows = pit.update([cx + 548, 120, cz + 218], time, 0);
    const bodies = rows.find(
      (b) =>
        b.revision === undefined &&
        b.instances.length > 12 &&
        b.instances.some((i) => Math.hypot(i.model[12] - cx - 545, i.model[14] - cz - 214) < 22),
    );
    assert.ok(bodies);
    return bodies.instances.map((i) => i.model.slice());
  };
  const start = snapshot(8.25),
    next = snapshot(8.75);
  assert.equal(start.length, next.length);
  for (let i = 0; i < start.length; i++) {
    const a = start[i],
      b = next[i];
    const dx = b[12] - a[12],
      dz = b[14] - a[14];
    assert.ok(Math.hypot(dx, dz) > 3.6 && Math.hypot(dx, dz) < 4.61);
    assert.ok(dx * a[8] + dz * a[10] > 3.63);
    const h = a[13] - quarryHeight(a[12], a[14]);
    assert.ok(h > 0 && h < 0.63);
  }
  pit.destroy();
});

test("the assay ring responds to scans while leaving the centre unobstructed from above", () => {
  const port = recorder();
  const pit = createQuarry(port, quarryHeight);
  const rows = pit.update(quarrySite, 5, 0);
  const lamps = rows
    .flatMap((r) => r.instances)
    .filter((i) => i.emissive !== undefined && Math.hypot(i.model[12] - cx, i.model[14] - cz) < 4);
  assert.ok(lamps.length > 0);
  const before = lamps.map((i) => i.emissive ?? 0);
  pit.update(quarrySite, 5, 1);
  for (const [index, lamp] of lamps.entries()) assert.ok((lamp.emissive ?? 0) > before[index]);
  let inner = Infinity;
  for (const { mesh, instances } of rows) {
    const data = port.meshes.get(mesh);
    assert.ok(data);
    const v = data.vertices;
    for (const { model: m } of instances) {
      for (let i = 0; i < v.length; i += 12) {
        const x = v[i],
          y = v[i + 1],
          z = v[i + 2];
        if (m[1] * x + m[5] * y + m[9] * z + m[13] - cy < 0.1) continue;
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12] - cx;
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14] - cz;
        inner = Math.min(inner, wx * wx + wz * wz);
      }
    }
  }
  assert.ok(inner >= 16 ** 2 && inner < 24 ** 2);
  pit.destroy();
});

test("the hoist balances a rising ore skip with a descending counterweight", () => {
  const port = recorder();
  const pit = createQuarry(port, quarryHeight);
  const inspect = (time: number) => {
    const rows = pit.update(quarrySite, time, 0);
    const hoist = rows.find(
      (b) =>
        b.revision === undefined &&
        b.instances.length === 2 &&
        b.instances.every(
          ({ model }) =>
            Math.hypot(model[12] - cx + 202, model[14] - cz - 127) < 17 && model[5] === 1,
        ),
    );
    assert.ok(hoist);
    return hoist.instances.map((i) => i.model[13]);
  };
  const start = inspect(0),
    peak = inspect(19);
  assert.ok(Math.abs(start[0] - peak[0]) > 75);
  assert.ok(Math.abs(start[0] + start[1] - peak[0] - peak[1]) < 0.001);
  pit.destroy();
});

test("the flush shaft cover closes the gap between the inner seal and the survey datum", () => {
  const port = recorder();
  const pit = createQuarry(port, quarryHeight);
  const rows = pit.update(quarrySite, 8, 0);
  let top = 0;
  for (const row of rows) {
    if (
      !row.instances.some((i) => Math.abs(i.model[12] - cx) < 1 && Math.abs(i.model[14] - cz) < 1)
    )
      continue;
    const data = port.meshes.get(row.mesh);
    assert.ok(data);
    const v = data.vertices;
    for (let i = 0; i < v.length; i += 12) {
      if (Math.hypot(v[i], v[i + 2]) > 1) continue;
      top = Math.max(top, v[i + 1]);
    }
  }
  assert.ok(top > 0.014 && top < 0.1);
  pit.destroy();
});

test("work lights follow the flight without exceeding the local light allowance", () => {
  const port = recorder(),
    pit = createQuarry(port, quarryHeight);
  assert.equal(pit.lights().length, 0);
  for (const eye of [
    [cx, 130, cz],
    [cx - 108, 140, cz - 184],
    [cx + 52, 391, cz + 2344],
    [cx - 936, 398, cz - 2193],
  ] as const) {
    pit.update(eye, 8, 0.1);
    const lights = pit.lights();
    assert.ok(lights.length > 0 && lights.length <= 12);
    let last = 0;
    for (const light of lights) {
      const [x, y, z] = light.position;
      const distance = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
      assert.ok(distance >= last && distance < 1380);
      assert.ok(light.intensity > 0 && light.radius > 0 && light.color.every(Number.isFinite));
      last = distance;
    }
  }
  pit.update([cx, 5500, cz], 8, 0.1);
  assert.equal(pit.lights().length, 0);
  pit.destroy();
  assert.equal(pit.lights().length, 0);
});

test("a work light fades before it leaves the active radius and recovers on approach", async () => {
  const { WorkLights } = await import("../lamps.ts");
  const pool = new WorkLights();
  pool.add([0, 0, 0], [0, -1, 0], [1, 1, 1], 1000, 100);
  pool.select([0, 1374, 0]);
  assert.ok(pool.values()[0].intensity < 15);
  pool.select([0, 876, 0]);
  assert.equal(pool.values()[0].intensity, 1000);
  pool.select([0, 1381, 0]);
  assert.equal(pool.values().length, 0);
});

test("Treads, transfer galleries and paired pipelines have distinct depths", () => {
  const port = recorder();
  const pit = createQuarry(port, quarryHeight);
  try {
    for (const data of port.meshes.values()) assertDistinctFaces(data);
  } finally {
    pit.destroy();
  }
});
