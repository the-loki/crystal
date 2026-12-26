import assert from "node:assert/strict";
import { test } from "node:test";
import { course, offset, roadbed } from "../road.ts";
import { quarryHeight, quarrySite } from "../terrain.ts";

const [cx, , cz] = quarrySite;
const ground = (x: number, z: number) => quarryHeight(x + cx, z + cz);

test("the double lane strip fits the ramp and lands both turning circles on level pads", () => {
  const path = course();
  const end = path.length - 1;
  assert.ok(path[end].metres > 11400 && path[end].metres < 12600);
  for (const [n, h] of [
    [0, 65],
    [end, 365],
  ]) {
    const p = path[n];
    for (let i = 0; i < 40; i++) {
      const a = (i * Math.PI) / 20;
      assert.equal(ground(p.x + 32 * Math.sin(a), p.z + 32 * Math.cos(a)), h);
    }
  }
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    assert.ok(b.metres > a.metres && b.metres - a.metres < 22);
    assert.ok(Math.abs(b.dx * a.dx + b.dz * a.dz) > 0.97);
    for (const side of [-1, 1]) {
      const h = (p: typeof a) => ground(...offset(p, p.lane * side));
      assert.ok(Math.abs(h(a) - h(b)) / (b.metres - a.metres) < 0.12);
    }
  }
});

test("both drive lanes have positive relief above the ground and the gravel shoulders taper in", () => {
  const path = course();
  const data = roadbed(path, ground);
  const v = data.vertices;
  for (let i = 0; i < v.length; i += 12) {
    const height = v[i + 1] - ground(v[i], v[i + 2]);
    assert.ok(v[i + 4] > 0.877);
    if (Math.abs(v[i + 7]) < 0.79) assert.ok(height > 0.18 && height < 0.57);
    if (Math.abs(v[i + 7]) > 0.992) assert.ok(height < 0);
  }
});

test("the haul circuit follows both grades and turns smoothly through the two loading bays", async () => {
  const { haulCircuit } = await import("../traffic.ts");
  const route = haulCircuit(course(), (x, z) => [x, ground(x, z), z]);
  const previous = new Float32Array(16),
    model = new Float32Array(16);
  const poses = (distance: number) => {
    const load = route.pose(model, distance);
    assert.ok(load >= 0 && load <= 1);
    assert.ok(model.every(Number.isFinite) && model[15] === 1);
    for (const j of [0, 4, 8])
      assert.ok(Math.abs(Math.hypot(model[j], model[j + 1], model[j + 2]) - 1) < 0.0001);
    const h = model[13] - ground(model[12], model[14]);
    assert.ok(h > 0.15 && h < 0.64);
    return load;
  };
  assert.ok(route.length > 23800 && route.length < 24250);
  assert.equal(poses(740), 1);
  assert.equal(poses(-740), 0);
  poses(-1);
  for (let d = 0; d <= route.length; d++) {
    previous.set(model);
    poses(d);
    const dx = model[12] - previous[12],
      dz = model[14] - previous[14];
    assert.ok(Math.abs(Math.hypot(dx, dz) - 1) < 0.027);
    assert.ok(dx * model[8] + dz * model[10] > 0.96);
    assert.ok(Math.abs(previous[13] - model[13]) < 0.13);
  }
  poses(8);
  previous.set(model);
  poses(route.length + 8);
  assert.deepEqual(model, previous);
});

test("haul gantries span both lanes with over three metres to spare above a loaded truck", async () => {
  const { gantry } = await import("../shoulder.ts");
  const { vertices: v } = gantry();
  let clearance = Infinity,
    lowest = Infinity;
  for (let i = 0; i < v.length; i += 12) {
    if (Math.abs(v[i]) < 15.6) clearance = Math.min(clearance, v[i + 1]);
    lowest = Math.min(lowest, v[i + 1]);
  }
  assert.ok(clearance > 13.23 && clearance < 22);
  assert.ok(lowest < -0.8);
});

test("the conveyor has level tower foundations clear of both spiral crossings", async () => {
  const { transferLine } = await import("../conveyor.ts");
  const path = course();
  let crossings = 0;
  for (let i = 0; i < transferLine.length; i++) {
    const [x, y, z] = transferLine[i];
    assert.ok(path.every((p) => Math.hypot(x - p.x, z - p.z) > 52));
    for (const dx of [-14, 14])
      for (const dz of [-14, 14]) assert.ok(Math.abs(ground(x + dx, z + dz) - ground(x, z)) < 2);
    if (!i) continue;
    const [u, h, v] = transferLine[i - 1];
    const grade = Math.abs(y - h) / Math.hypot(x - u, z - v);
    assert.ok(grade < 0.252);
    let crosses = false;
    for (let j = 0; j <= 40; j++) {
      const t = j / 40,
        px = u + (x - u) * t,
        pz = v + (z - v) * t;
      const clearance = h + (y - h) * t - ground(px, pz);
      assert.ok(clearance > 31);
      if (path.some((p) => Math.hypot(px - p.x, pz - p.z) < 14)) crosses = true;
    }
    if (crosses) crossings++;
  }
  assert.equal(crossings, 2);
});
