import assert from "node:assert/strict";
import { test } from "node:test";
import { createPort, portSite } from "../index.ts";
import { recorder } from "./site.ts";

const [x, y, z] = portSite;
test("service tugs use opposite side lanes, stop at both ends and spin the axles with travel", () => {
  const render = recorder(),
    port = createPort(render, () => 512);
  const pose = (seconds: number) => {
    const rows = port.update([x, y + 6, z + 13], seconds, 0, [x, y + 2, z], 0);
    const groups = rows.filter(
      (b) =>
        b.instances.length >= 2 &&
        b.instances.every(
          ({ model: m, motionId: id }) =>
            id !== undefined && Math.abs(Math.abs(m[12] - x) - 19.172) < 0.021 && m[13] - y < 1.151,
        ),
    );
    const bodies = groups.find(({ instances }) => instances.length === 2);
    const axles = groups.find(({ instances }) => instances.length === 4);
    assert.ok(bodies && axles);
    return [bodies, axles].map((row) => row.instances.map(({ model: m }) => m.slice()));
  };
  const still = pose(0),
    start = pose(6.413),
    next = pose(6.513);
  assert.deepEqual(pose(1), still);
  assert.deepEqual(pose(6.413), start);
  for (const side of [0, 1]) {
    const delta = next[0][side][14] - start[0][side][14];
    assert.ok(Math.abs(delta) > 0.24 && Math.abs(delta) < 0.44);
    const a = start[1][2 * side],
      b = next[1][2 * side];
    assert.notDeepEqual(a.slice(4, 12), b.slice(4, 12));
    assert.ok(Math.abs(b[14] - a[14] - delta) < 0.004);
  }
  assert.equal(
    Math.sign(next[0][0][14] - start[0][0][14]),
    -Math.sign(next[0][1][14] - start[0][1][14]),
  );
  for (let i = 0; i < 180; i++) {
    const [tracks] = pose(i * 0.35);
    for (const m of tracks) assert.ok(m[14] - z >= -70.5 && m[14] - z <= 23.51);
  }
  port.destroy();
});

test("a wind sleeve bends in several linked sections without opening gaps or drifting off the mast", () => {
  const render = recorder(),
    port = createPort(render, () => 512);
  const read = (t: number) => {
    const rows = port.update([x, y + 5, z + 12], t, 0, [x, y + 2, z], 0);
    const sleeves = rows
      .flatMap((b) => b.instances)
      .filter(
        ({ model: m, motionId: id }) =>
          id !== undefined &&
          m[12] < x - 19 &&
          m[12] > x - 33 &&
          m[13] > y + 5.5 &&
          m[13] < y + 11 &&
          m[14] < z - 19 &&
          m[14] > z - 32,
      )
      .map(({ model }) => model.slice());
    assert.ok(sleeves.length >= 6 && sleeves.length <= 15);
    return sleeves;
  };
  const calm = read(0),
    gust = read(4.11);
  assert.deepEqual(calm, read(0));
  for (const [base] of [calm, gust]) {
    assert.ok(Math.abs(Math.hypot(base[12] - x + 24.99, base[14] - z + 22.414) - 0.694) < 0.002);
    assert.ok(Math.abs(base[13] - y - 9.147) < 0.002);
  }
  assert.notDeepEqual(calm.at(-1), gust.at(-1));
  for (let f = 0; f < 30; f++) {
    const poses = read(f * 0.509);
    for (let i = 1; i < poses.length; i++) {
      const a = poses[i - 1],
        b = poses[i];
      for (let j = 0; j < 3; j++)
        assert.ok(Math.abs(a[12 + j] + a[8 + j] * 0.447 - b[12 + j]) < 0.003);
    }
  }
  port.destroy();
});
test("adjacent sleeve panels share the entire rim, including during a gust", () => {
  const render = recorder(),
    port = createPort(render, () => 512);
  for (const t of [0, 1.113, 3.144, 5.38, 8.334]) {
    const batches = port
      .update([x, y + 8, z + 11], t, 0, [x, y + 2, z], 0)
      .filter(
        (b) =>
          b.instances.length === 1 &&
          b.instances[0].motionId !== undefined &&
          Math.abs(b.instances[0].model[12] - x + 26) < 6 &&
          Math.abs(b.instances[0].model[14] - z + 22) < 6,
      );
    assert.equal(batches.length, 8);
    const rings = batches.map(({ mesh, instances }) => {
      const data = render.meshes.get(mesh);
      assert.ok(data);
      const m = instances[0].model;
      const ring = (start: number) =>
        Array.from({ length: 24 }, (_, j) => {
          const k = (start + j) * 12,
            v = data.vertices;
          return [0, 1, 2].map(
            (i) => m[i] * v[k] + m[i + 4] * v[k + 1] + m[i + 8] * v[k + 2] + m[i + 12],
          );
        });
      return { front: ring(0), back: ring(24) };
    });
    for (let i = 1; i < rings.length; i++)
      for (let j = 0; j < 24; j++) {
        const a = rings[i - 1].back[j],
          b = rings[i].front[j];
        assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.00068);
      }
  }
  port.destroy();
});

test("airside service islands keep fuel stores away from the launch lane and moving traffic", async () => {
  const { portColliders } = await import("../index.ts");
  const boxes = portColliders();
  const hit = (u: number, v: number, w: number) =>
    boxes.some(
      ({ center, size }) =>
        Math.abs(u + x - center[0]) < size[0] * 0.5 &&
        Math.abs(v + y - center[1]) < size[1] * 0.5 &&
        Math.abs(w + z - center[2]) < size[2] * 0.5,
    );
  for (const [u, w] of [
    [-49, 46],
    [52, 44],
    [-43, -15],
    [-53, -18],
  ])
    assert.ok(hit(u, 3.511, w));
  for (const side of [-1, 1])
    for (let j = -67; j <= 21; j++)
      for (const a of [17.9, 19.172, 20.35])
        assert.ok(!hit(a * side, 1.35, j), [a * side, 1.35, j].join());
});
