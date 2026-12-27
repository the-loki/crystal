import assert from "node:assert/strict";
import { test } from "node:test";
import { gearClearance } from "../../craft/index.ts";
import { createPort, portColliders, portSite } from "../index.ts";
import { points, recorder } from "./site.ts";

const [x, y, z] = portSite;
const craft = [x, y + gearClearance, z] as const;
const eye = [x - 9.6, y + 5.8, z + 12.7] as const;
const ground = () => 512;

test("the launch deck matches the parked skid datum and leaves room for a vertical departure", () => {
  assert.deepEqual(portSite, [2048, 512.32, 8480]);
  const render = recorder();
  const port = createPort(render, ground);
  const list = port.update(eye, 12.84, 0, craft, 0);
  let center = -1,
    inner = Infinity;
  points(list, render.meshes, portSite, (x, y, z) => {
    const r = Math.hypot(x, z);
    if (r < 2.9) center = Math.max(center, y);
    if (y > 0.12) inner = Math.min(inner, r);
  });
  assert.ok(Math.abs(center) < 0.0015);
  assert.ok(inner > 6.35);
  const groundBox = portColliders().find(({ center }) => center[0] === x && center[2] === z);
  assert.ok(groundBox && Math.abs(groundBox.center[1] + groundBox.size[1] / 2 - y) < 0.001);
  port.destroy();
});

test("the port cleans up partially constructed geometry, invalid terrain and repeated shutdown", () => {
  const broken = recorder(3);
  assert.throws(() => createPort(broken, ground), /Upload/);
  assert.equal(broken.live(), 0);
  const fake = recorder();
  assert.throws(() => createPort(fake, () => Number.NaN), /height/);
  assert.equal(fake.live(), 0);
  const port = createPort(fake, ground);
  assert.throws(() => port.update(eye, Number.NaN, 0, craft, 0), /controls/);
  port.destroy();
  port.destroy();
  assert.equal(fake.live(), 0);
  assert.equal(port.inspect().bytes, 0);
  assert.throws(() => port.update(eye, 0, 0, craft, 0), /released/);
  assert.equal(port.lights().length, 0);
});

test("throttle pitches both sets of jet deflectors and rewinding restores all seats", () => {
  const render = recorder(),
    port = createPort(render, ground);
  function vanes(throttle: number, vehicle: readonly [number, number, number]) {
    const rows = port.update(eye, 8, 0, vehicle, throttle);
    const fins = rows.find(
      ({ instances }) =>
        instances.length > 14 &&
        instances.every(
          ({ model: m }) =>
            Math.abs(Math.abs(m[12] - x) - 1.62) < 0.19 && m[14] - z > 2.6 && m[14] - z < 5.1,
        ),
    );
    assert.ok(fins);
    return fins.instances.map(({ model }) => model.slice());
  }
  const parked = vanes(0, craft),
    running = vanes(1, craft);
  assert.deepEqual(vanes(0, craft), parked);
  assert.deepEqual(vanes(1, [x, y + 138, z]), parked);
  for (let i = 0; i < running.length; i++) {
    const a = parked[i],
      b = running[i];
    assert.deepEqual(a.slice(12), b.slice(12));
    assert.ok(Math.abs(b[6] - a[6]) > 0.65);
  }
  port.destroy();
});

test("the umbilicals disengage at low throttle and stay stowed on approach until parked", () => {
  const render = recorder(),
    port = createPort(render, ground);
  const coupling = (throttle: number, vehicle: readonly [number, number, number]) => {
    const rows = port.update(eye, 11.1, 0, vehicle, throttle);
    const pair = rows.find(
      ({ instances }) =>
        instances.length === 2 &&
        instances.every(
          ({ model: m, motionId }) =>
            motionId !== undefined &&
            Math.abs(m[14] - z - 1.716) < 0.009 &&
            m[13] - y > 0.89 &&
            Math.abs(m[1]) < 0.03,
        ),
    );
    assert.ok(pair);
    return pair.instances.map(({ model: m }) => m.slice());
  };
  const parked = coupling(0, craft),
    stowed = coupling(0.57, craft);
  assert.deepEqual(stowed, coupling(0, [x, y + 7.86, z]));
  assert.deepEqual(stowed, coupling(0, [x + 11, y + gearClearance, z]));
  assert.deepEqual(parked, coupling(0, craft));
  for (let i = 0; i < 2; i++) {
    assert.ok(Math.abs(parked[i][12] - x) > 6.7 && Math.abs(parked[i][12] - x) < 7.7);
    assert.ok(Math.abs(stowed[i][12] - x) > 10);
    assert.ok(parked[i][13] > stowed[i][13] + 0.53);
  }
  for (let i = 0; i < 8; i++) {
    const rows = port.update(eye, i, 0, craft, i / 14);
    let clearance = Infinity;
    points(
      rows.filter(({ revision }) => revision === undefined),
      render.meshes,
      portSite,
      (x, y, z) => {
        if (y > 0.116 && Math.abs(z) < 4.7) clearance = Math.min(clearance, Math.abs(x));
      },
    );
    assert.ok(clearance > 6.6);
  }
  port.destroy();
});

test("geometry has finite normals, durable motion identifiers and a falling submission budget at distance", () => {
  const render = recorder(),
    port = createPort(render, ground);
  let bytes = 0;
  for (const data of render.meshes.values()) {
    const v = data.vertices;
    bytes += v.byteLength + data.indices.byteLength;
    assert.ok(v.length % 12 === 0 && v.every(Number.isFinite));
    assert.ok(data.indices.every((i) => i < v.length / 12));
    for (let i = 0; i < v.length; i += 12)
      assert.ok(Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1) < 0.002);
  }
  assert.ok(render.variants.every((n) => n >= 1600 && n <= 1699));
  assert.ok(bytes < 13 * 1024 ** 2);
  const observations = [18, 900, 4600, 23000].map((height) => {
    const list = port.update([x, y + height, z], 3.37, 0, craft, 0.629);
    const motion = new Set();
    let triangles = 0,
      instances = 0;
    for (const row of list) {
      const mesh = render.meshes.get(row.mesh);
      assert.ok(mesh);
      triangles += (mesh.indices.length * row.instances.length) / 3;
      instances += row.instances.length;
      for (const item of row.instances) {
        assert.ok(item.model.every(Number.isFinite));
        if (row.revision !== undefined) continue;
        assert.ok(item.motionId !== undefined && !motion.has(item.motionId));
        motion.add(item.motionId);
      }
    }
    assert.deepEqual(port.inspect(), {
      instances,
      triangles,
      batches: list.length,
      bytes,
      meshes: render.meshes.size,
      materials: render.variants.length,
    });
    return triangles;
  });
  const [near, mid, far, none] = observations;
  assert.ok(near < 430000 && mid < 96000 && far < 61000 && far > 0, observations.join());
  assert.ok(near > mid && mid > far && none === 0);
  port.destroy();
});

test("flush service vents follow the turntable without entering the sliding arm tracks", () => {
  const render = recorder();
  const port = createPort(render, ground);
  function vents(eyeX: number) {
    const rows = port.update([eyeX, y + 3, z], 0, 0, craft, 0);
    const quadrants = new Set<number>();
    points(rows, render.meshes, portSite, (x, y, z) => {
      const r = Math.hypot(x, z);
      if (r < 7.14 || r > 8.59 || Math.abs(z) < 3.42 || y < 0.001) return;
      assert.ok(y < 0.05, "raised lip above maintenance plate");
      quadrants.add(Math.sign(x) + 2 * Math.sign(z));
    });
    return quadrants.size;
  }
  assert.equal(vents(x), 4);
  assert.equal(vents(x + 900), 0);
  port.destroy();
});
