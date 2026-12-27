import assert from "node:assert/strict";
import { test } from "node:test";
import { transform, transformPoint, type Vec3 } from "@crystal/geometry";
import type { MaterialOptions, MeshData } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { rig } from "../../craft/motion.ts";
import { airframe } from "../../flight/attitude.ts";
import { createWake, type WakeVehicle } from "../index.ts";
import { kind } from "../sheet.ts";

function port(fail = false) {
  let live = 0,
    writes = 0;
  let data = new Float32Array();
  const destroy = () => {
    live--;
  };
  return {
    live: () => live,
    vertices: () => data,
    writes: () => writes,
    createDynamicMesh(mesh: MeshData) {
      live++;
      return {
        vertex: {} as GPUBuffer,
        extra: undefined,
        revision: 0,
        write(vertices: Float32Array) {
          assert.equal(vertices.length, mesh.vertices.length);
          data = vertices.slice();
          writes++;
        },
        invalidate() {},
        destroy,
      };
    },
    createMaterial({ variant = 0 }: MaterialOptions = {}) {
      if (fail) throw Error("upload");
      assert.ok(variant >= 2050 && variant <= 2099);
      live++;
      return { masked: false, maskRevision: 0, invalidateMask() {}, destroy };
    },
  };
}
function pose(t: number, altitude = 6, speed = 180, bank = 0): WakeVehicle {
  const position: Vec3 = [12500, altitude, 9200 - speed * t];
  return {
    position,
    velocity: [0, 0, -speed],
    throttle: speed ? 1 : 0,
    hover: speed ? 0 : 1,
    boost: speed > 220 ? 1 : 0,
    model: transform(position, airframe(0, 0, bank)),
    bank,
    pitch: 0,
    scan: 0,
  };
}
const eye: Vec3 = [12500, 16, 9225];

test("one transparent mesh follows both rotating nozzles during hover and banking", () => {
  const renderer = port();
  const wake = createWake(renderer, () => 0);
  const joints = rig();
  for (const speed of [0, 180, 310]) {
    const vehicle = pose(0, 18, speed, 0.57);
    const batches = wake.update(eye, 0, vehicle, true);
    assert.equal(batches.length, 1);
    assert.equal(batches[0].transparent, true);
    assert.equal(batches[0].castShadow, false);
    assert.equal(batches[0].instances.length, 1);
    assert.equal(wake.inspect().jets, 2);
    joints.update(vehicle.model, { ...vehicle, time: 0, pitch: 0, gear: 0 });
    const data = renderer.vertices();
    const origin = batches[0].instances[0].model;
    const centers: Vec3[] = [];
    for (let j = 0; j < wake.inspect().quads * 48; j += 48) {
      if (data[j + 10] !== kind.flame) continue;
      const mid = (k: number) => (data[j + k] + data[j + k + 12]) / 2;
      centers.push(transformPoint(origin, [mid(0), mid(1), mid(2)]));
    }
    for (const axis of joints.frames.nozzle) {
      const [x, y, z] = transformPoint(axis, [0, 0, -1.07]);
      assert.ok(centers.some((c) => Math.hypot(c[0] - x, c[1] - y, c[2] - z) < 0.03));
    }
  }
  wake.destroy();
  assert.equal(renderer.live(), 0);
});

test("Spray and wake crests ride an elevated water table", () => {
  const renderer = port(),
    wake = createWake(
      renderer,
      () => 68,
      undefined,
      () => 68,
    );
  try {
    const camera: Vec3 = [12500, 84, 9240];
    for (let i = 0; i < 40; i++) wake.update(camera, i / 60, pose(i / 60, 74));
    const { spray, dust, ripples } = wake.inspect();
    assert.ok(spray > 3 && ripples > 3, JSON.stringify({ spray, dust, ripples }));
    assert.equal(dust, 0);
    const batches = wake.update(camera, 1, pose(1, 74, 0), true);
    const verts = renderer.vertices();
    let rings = 0;
    for (let j = 0; j < wake.inspect().quads * 48; j += 48) {
      if (verts[j + 10] !== kind.ripple) continue;
      rings++;
      const y = transformPoint(batches[0].instances[0].model, [
        verts[j],
        verts[j + 1],
        verts[j + 2],
      ])[1];
      assert.ok(Math.abs(y - 68.058) < 0.02);
    }
    assert.ok(rings > 0);
  } finally {
    wake.destroy();
  }
});

test("actual travel leaves paired vortices, salt spray and persistent surface ripples", () => {
  const renderer = port(),
    memory = new Memory();
  const wake = createWake(renderer, () => -4, memory);
  const run = (hz: number) => {
    for (let i = 0; i <= hz; i++) wake.update(eye, i / hz, pose(i / hz), i === 0);
    return renderer.vertices();
  };
  const first = run(60),
    before = wake.inspect();
  assert.ok(before.spray > 12 && before.ripples > 5 && before.vapor > 12);
  assert.equal(before.dust, 0);
  assert.equal(before.dropped, 0);
  assert.ok(first.every(Number.isFinite));
  const count = renderer.writes();
  wake.update(eye, 1, pose(1));
  assert.deepEqual(wake.inspect(), before);
  assert.equal(renderer.writes(), count);
  assert.deepEqual(run(60), first);
  assert.deepEqual(run(30), first);
  assert.ok(memory.status().ram.used > 0 && memory.status().ram.used < 100000);
  wake.destroy();
  wake.destroy();
  assert.equal(memory.status().count, 0);
  assert.equal(renderer.live(), 0);
  assert.throws(() => wake.update(eye, 2, pose(2)), /closed/);
});

test("dust stays over dry terrain, scan echoes respond to progress, and cuts clear airborne traces", () => {
  const renderer = port(),
    wake = createWake(renderer, () => 3);
  for (let i = 0; i < 60; i++) wake.update(eye, i / 60, pose(i / 60));
  assert.ok(wake.inspect().dust > 15);
  assert.equal(wake.inspect().ripples, 0);
  assert.equal(wake.inspect().spray, 0);
  assert.equal(wake.inspect().scan, 0);
  wake.update(eye, 1, { ...pose(1), scan: 0.83 });
  assert.ok(wake.inspect().scan > 0);
  wake.update(eye, 1.01, pose(0, 17));
  assert.equal(wake.inspect().dust, 0);
  assert.equal(wake.inspect().vapor, 0);
  const stopped = pose(0, 4.85, 0);
  for (let i = 0; i <= 60; i++) wake.update(eye, 2 + i / 60, stopped);
  assert.equal(wake.inspect().dust, 0);
  wake.update(eye, 3.01, pose(0, 6));
  assert.deepEqual(wake.update(eye, 3.1), []);
  assert.equal(wake.inspect().quads, 0);
  assert.equal(wake.update(eye, 10, pose(0, 1800)).length, 0);
  wake.destroy();
});

test("invalid telemetry and failed uploads leave resource ownership intact", () => {
  const memory = new Memory(),
    renderer = port(true);
  assert.throws(() => createWake(renderer, () => 0, memory), /upload/);
  assert.equal(memory.status().count, 0);
  assert.equal(renderer.live(), 0);
  const wake = createWake(port(), () => 0, memory);
  assert.throws(() => wake.update(eye, 0, { ...pose(0), velocity: [0, NaN, 0] }), RangeError);
  assert.throws(() => wake.update(eye, NaN, pose(0)), RangeError);
  assert.throws(() => wake.update(eye, 0, { ...pose(0), model: new Float32Array(3) }), RangeError);
  wake.destroy();
  assert.equal(memory.status().count, 0);
});
test("stationary rotor wash stays sparse and respects the raised deck and runway", () => {
  const renderer = port();
  for (const ground of [-9, 2, 512]) {
    const wake = createWake(renderer, () => ground);
    const airport = ground === 512;
    for (const z of [8480, 8330]) {
      const position: Vec3 = [2048, Math.max(0, ground) + 4.2, z];
      const camera: Vec3 = [2048, position[1] + 4, z + 17];
      const v = { ...pose(0, 4, 0), position, model: transform(position, [0, Math.PI, 0]) };
      for (let i = 0; i < 180; i++) wake.update(camera, i / 60, v, i === 0);
      const state = wake.inspect();
      assert.equal(state.jets, 2);
      assert.ok(state.quads < 21);
      if (airport) {
        assert.equal(state.dust, 0);
        const at: Vec3 = [2048, 514.17, 8480];
        wake.update(camera, 4, { ...v, position: at, model: transform(at, [0, Math.PI, 0]) }, true);
        assert.equal(wake.inspect().quads, 0);
      } else if (ground < 0) {
        assert.ok(state.spray > 1);
        assert.equal(state.ripples, 1);
      } else assert.ok(state.dust > 1);
    }
    wake.destroy();
  }
});
test("rotor pressure is visible immediately above loose ground and tapers at distance", () => {
  const renderer = port(),
    wake = createWake(renderer, () => 2);
  const craft = pose(0, 6.21, 0);
  wake.update(eye, 0, craft);
  const initial = wake.inspect();
  assert.ok(initial.dust >= 2);
  const near = renderer.vertices()[8];
  wake.update([12500, 6, 9625], 0, craft);
  const far = renderer.vertices()[8];
  assert.ok(far > 0 && far < near * 0.5);
  assert.equal(wake.inspect().dust, initial.dust);
  wake.update(eye, 0.6, pose(0.6, 35, 0));
  assert.equal(wake.inspect().dust, 0);
  wake.destroy();
});

test("near-field scan echoes conform across the width of a sloping ridge", () => {
  const renderer = port();
  const floor = (x: number, z: number) => 22 + 0.47 * (x - 12500) + 0.34 * (z - 9200);
  const wake = createWake(renderer, floor);
  const v = { ...pose(0, 30, 0), scan: 0.56 };
  const batches = wake.update(eye, 0, v);
  const origin = batches[0].instances[0].model;
  const data = renderer.vertices();
  let covered = 0;
  for (let j = 0; j < wake.inspect().quads * 48; j += 12) {
    if (data[j + 10] !== kind.scan) continue;
    const [x, y, z] = transformPoint(origin, [data[j], data[j + 1], data[j + 2]]);
    assert.ok(y > floor(x, z) && y - floor(x, z) < 0.25);
    covered++;
  }
  assert.ok(covered > 100);
  wake.destroy();
});

test("the hover footprint turns with the two lift fans without changing the lake plane", () => {
  const renderer = port(),
    wake = createWake(renderer, () => -3);
  const v = pose(0, 5, 0);
  wake.update(eye, 0, v);
  const north = renderer.vertices();
  wake.update(eye, 0, { ...v, model: transform(v.position, airframe(Math.PI / 2, 0, 0)) });
  const east = renderer.vertices();
  assert.equal(east[10], kind.ripple);
  assert.ok(Math.abs(east[0] - east[12]) < 0.001);
  assert.ok(Math.abs(north[0] - north[12]) > 14);
  assert.equal(north[1], east[1]);
  wake.destroy();
});
