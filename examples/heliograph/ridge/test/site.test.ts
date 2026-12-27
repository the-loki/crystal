import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { transformPoint } from "@crystal/geometry";
import type { MaterialOptions, Mesh, MeshData, Vec3 } from "@crystal/renderer";
import { heightmap } from "@crystal/terrain";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { assertDistinctFaces } from "../../test/faces.ts";
import { createRidge, ridgeColliders, ridgeSite } from "../index.ts";

const bytes = gunzipSync(readFileSync(new URL("../../assets/basin.bin.gz", import.meta.url)));
const { heightAt } = heightmap({ ...plateau, values: decodeRelief(bytes, side) });

function recorder(fail = Infinity) {
  const meshes = new Map<Mesh, MeshData>(),
    variants: number[] = [];
  let live = 0;
  function make() {
    if (fail === live + 1) throw Error("Upload interrupted");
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
    count: () => live,
    createMesh(data: MeshData) {
      const m = make();
      meshes.set(m, data);
      return m;
    },
    createMaterial({ variant = 0 }: MaterialOptions = {}) {
      variants.push(variant);
      return { ...make(), masked: false, maskRevision: 0, invalidateMask() {} };
    },
  };
}

test("The summit approach keeps steel landings and safety markings at distinct depths", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  try {
    for (const mesh of port.meshes.values()) assertDistinctFaces(mesh, 0.2);
  } finally {
    site.destroy();
  }
});

test("the scan deck stands clear of the cliff with two open approaches and a summit instrument", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  assert.deepEqual(ridgeSite, [12804, 1928, -1552]);
  const [sx, sy, sz] = ridgeSite;
  assert.ok(heightAt(sx, sz) < 1875 && heightAt(12944, -1552) > 1915);
  const items = site.update(ridgeSite, 8, 0.4, ridgeSite, 0);
  let tallest = 0,
    deck = 0,
    count = 0;
  for (const { mesh, instances } of items) {
    const data = port.meshes.get(mesh);
    assert.ok(data);
    const v = data.vertices;
    count += (data.indices.length * instances.length) / 3;
    assert.ok(v.every(Number.isFinite) && data.indices.every((i) => i < v.length / 12));
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        if (Math.hypot(x - sx, z - sz) < 35) deck = Math.max(deck, y);
        if (Math.hypot(x - 12944, z + 1552) < 50) tallest = Math.max(tallest, y);
      }
  }
  assert.ok(tallest > 1994 && tallest < 2120);
  assert.ok(deck >= 1917 && deck < sy - 4);
  assert.ok(count < 740000);
  assert.ok(port.variants.every((k) => k >= 1800 && k < 1900));
  const boxes = ridgeColliders();
  assert.ok(boxes.length > 12 && boxes.length < 180);
  function blocks([x, y, z]: Vec3) {
    return boxes.some(({ center: [cx, cy, cz], size: [a, b, c], yaw = 0 }) => {
      const u = x - cx,
        v = z - cz,
        cos = Math.cos(yaw),
        sin = Math.sin(yaw);
      return (
        Math.abs(y - cy) <= b / 2 &&
        Math.abs(cos * u - sin * v) <= a / 2 &&
        Math.abs(sin * u + cos * v) <= c / 2
      );
    });
  }
  assert.ok(blocks([sx, 1917, sz]) && blocks([12944, 1950, -1552]));
  for (let x = -30; x <= 30; x += 4)
    for (let t = 0; t < 480; t += 4) {
      assert.ok(!blocks([sx + x, sy, sz + t]));
      assert.ok(!blocks([sx - t, sy, sz + x]));
    }
  site.destroy();
  assert.equal(port.count(), 0);
});

test("the radar slews without invalidating the fixed foundation and lamps fade under bright sky", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  const list = site.update(ridgeSite, 3, 0, ridgeSite, 0);
  const radio = list.find((row) => String(row.instances[0].motionId).includes("/dish/"));
  assert.ok(radio && !radio.castShadow);
  const before = radio.instances[0].model.slice();
  const uploads = port.meshes.size;
  const initial = site.lights().reduce((sum, l) => sum + l.intensity, 0);
  site.update(ridgeSite, 38, 1, ridgeSite, 1);
  assert.notDeepEqual(radio.instances[0].model, before);
  assert.deepEqual(radio.instances[0].model.slice(12), before.slice(12));
  assert.equal(port.meshes.size, uploads);
  assert.ok(site.lights().length > 0 && site.lights().length <= 16);
  assert.ok(site.lights().reduce((sum, l) => sum + l.intensity, 0) > initial * 2);
  assert.ok(
    list.some((row) => row.castShadow) &&
      list.every((row) => !row.castShadow || row.revision === 0),
  );
  assert.equal(site.update([-14900, 15, -10400], 80, 0, ridgeSite, 0).length, 0);
  assert.equal(site.lights().length, 0);
  site.destroy();
  site.destroy();
  assert.equal(port.count(), 0);
  assert.throws(() => site.update(ridgeSite, 38, 1, ridgeSite, 1), /released/);
});

test("a failed ridge upload leaves no meshes or material references live", () => {
  const port = recorder(6);
  assert.throws(() => createRidge(port, heightAt), /interrupted/);
  assert.equal(port.count(), 0);
});

test("both tramways clear the sampled mountain even at maximum sag and two cabins pass in opposite lanes", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  const list = site.update(ridgeSite, 0, 0, ridgeSite, 0);
  const cabins = list.find((batch) => String(batch.instances[0].motionId).includes("/cabins/"));
  assert.ok(cabins && cabins.instances.length === 2 && !cabins.castShadow);
  let closest = Infinity,
    lowest = Infinity,
    highest = -Infinity;
  for (let i = 0; i <= 720; i++) {
    site.update(ridgeSite, i / 6, 0, ridgeSite, 0);
    const [a, b] = cabins.instances.map(({ model }) => model.slice(12));
    closest = Math.min(closest, Math.hypot(a[0] - b[0], a[2] - b[2]));
    lowest = Math.min(lowest, a[1], b[1]);
    highest = Math.max(highest, a[1], b[1]);
    for (const [x, y, z] of [a, b]) assert.ok(y - 11 - heightAt(x, z) > 8);
  }
  assert.ok(closest > 11 && closest < 14);
  assert.ok(highest >= 1934 && lowest <= 1485);
  site.destroy();
});

test("sondes drift above the skyline and keep each line taut from winch to gondola", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  const list = site.update(ridgeSite, 0, 0, ridgeSite, 0);
  const bags = list.find((b) => String(b.instances[0].motionId).includes("/sondes/"));
  const ropes = list.find((b) => String(b.instances[0].motionId).includes("/tethers/"));
  assert.ok(bags && ropes && bags.instances.length >= 5);
  assert.equal(bags.instances.length, ropes.instances.length);
  assert.ok(!bags.castShadow && !ropes.castShadow);
  const start = bags.instances[0].model.slice();
  for (let i = 0; i < 80; i++) {
    site.update(ridgeSite, i * 3, 0.75, ridgeSite, 0.21);
    bags.instances.forEach(({ model }, k) => {
      const [x, y, z] = transformPoint(model, [0, 0, 0]);
      assert.ok(y > 1990 && y < 2240 && Math.hypot(x - ridgeSite[0], z - ridgeSite[2]) > 123);
      const tether = ropes.instances[k].model;
      const [a, b, c] = transformPoint(tether, [0, 0, 0]);
      assert.ok(Math.abs(heightAt(a, c) + 5 - b) < 0.02);
      const [u, v, w] = transformPoint(tether, [0, 1, 0]);
      assert.ok(Math.hypot(x - u, y - v, z - w) < 0.01);
    });
  }
  assert.notDeepEqual(bags.instances[0].model, start);
  site.update(ridgeSite, 0, 0, ridgeSite, 0);
  assert.deepEqual(bags.instances[0].model, start);
  site.destroy();
});

test("partial lock crosses the azimuth seam continuously and the pad reports scan progress", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  const list = site.update(ridgeSite, 18, 0.5, ridgeSite, 0);
  const radar = list.find((b) => String(b.instances[0].motionId).includes("/dish/"));
  const ring = list.find((b) => String(b.instances[0].motionId).includes("/apron/"));
  assert.ok(radar && ring);
  let previous: number[] = [];
  for (let i = -100; i <= 100; i++) {
    const t = i * Math.PI * 0.01;
    site.update(
      ridgeSite,
      18,
      0.5,
      [12944 + Math.sin(t) * 188, 2027, -1552 + Math.cos(t) * 188],
      0,
    );
    const current = Array.from(radar.instances[0].model.slice(8, 11));
    if (previous.length) assert.ok(Math.hypot(...current.map((c, k) => previous[k] - c)) < 0.16);
    previous = current;
  }
  const deck = ring.instances[0];
  assert.equal(deck.parameter, 0.5);
  site.update(ridgeSite, 19, 1, ridgeSite, 1);
  assert.equal(deck.parameter, 1);
  assert.equal(deck.emissive ?? 0, 0);
  site.destroy();
});

test("weather instruments move independently of the deck, with detailed near-field structures culled at distance", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  const batches = site.update(ridgeSite, 2, 0.05, ridgeSite, 0);
  const rotor = batches.find((b) => String(b.instances[0].motionId).includes("/anemometer/"));
  const field = batches.find((b) => String(b.instances[0].motionId).includes("/walkways/"));
  assert.ok(rotor && field?.castShadow && !rotor.castShadow);
  const start = rotor.instances[0].model.slice();
  site.update(ridgeSite, 3, 0.05, ridgeSite, 0);
  assert.notDeepEqual(rotor.instances[0].model, start);
  const distant = site.update([9216, 2248, -1552], 3, 0.05, ridgeSite, 0);
  assert.ok(!distant.includes(field) && !distant.includes(rotor));
  assert.ok(distant.some((b) => String(b.instances[0].motionId).includes("/summit/")));
  site.destroy();
});

test("the tram terminals, dish and undercroft have local lamps, and dynamic structures retain a bounded GPU footprint", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  const items = site.update(ridgeSite, 23, 0.52, ridgeSite, 1);
  const lamps = site.lights();
  assert.ok(lamps.length <= 16);
  for (const [x, y, z] of [
    [12864, 1931, -1632],
    [11944, 1474, -2296],
    [12804, 1897, -1552],
    [12944, 1987, -1552],
  ]) {
    assert.ok(
      lamps.some(({ position: [a, b, c], radius }) => Math.hypot(x - a, y - b, z - c) < radius),
    );
  }
  const ids = items.flatMap((b) => b.instances.map((i) => i.motionId));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(items.length <= 28);
  const bytes = Array.from(port.meshes.values()).reduce(
    (sum, data) => sum + data.vertices.byteLength + data.indices.byteLength,
    0,
  );
  assert.ok(bytes < 9 * 1024 ** 2);
  site.destroy();
});

test("flying away preserves every balloon and the tracking silhouette at a lower triangle count", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  function cost(x: number) {
    const list = site.update([x, 2031, -1552], 7, 0.47, ridgeSite, 0.7);
    const mobile = list.filter((row) => !row.castShadow);
    const IDs = mobile.flatMap((b) => b.instances.map((i) => i.motionId));
    assert.ok(IDs.includes("ridge/dish/0") && IDs.includes("ridge/sondes/5"));
    return mobile.reduce(
      (sum, row) =>
        sum + ((port.meshes.get(row.mesh)?.indices.length ?? 0) * row.instances.length) / 3,
      0,
    );
  }
  const full = cost(12756),
    far = cost(8750);
  assert.ok(far < full * 0.19);
  assert.equal(cost(12756), full);
  site.destroy();
});

test("invalid playback state is rejected before changing the last rendered frame", () => {
  const port = recorder(),
    site = createRidge(port, heightAt);
  const list = site.update(ridgeSite, 5, 0.2, ridgeSite, 0.8);
  const before = list.map((b) => b.instances[0].model.slice());
  const bad: Vec3 = [0, 0, NaN];
  assert.throws(() => site.update(bad, 8, 0, ridgeSite, 0), /state/);
  assert.throws(() => site.update(ridgeSite, 8, 0.7, bad, 0), /state/);
  assert.throws(() => site.update(ridgeSite, 8, 1.1, ridgeSite, 0), /state/);
  assert.throws(() => site.update(ridgeSite, 8, 0.7, ridgeSite, NaN), /state/);
  assert.throws(() => site.update(ridgeSite, Infinity, 0.7, ridgeSite, 0.6), /state/);
  assert.deepEqual(
    list.map((b) => b.instances[0].model.slice()),
    before,
  );
  site.destroy();
});

test("the highest collision plane beneath the landing gear coincides with the painted deck", () => {
  const [x, , z] = ridgeSite;
  const port = recorder(),
    site = createRidge(port, heightAt);
  const deck = site
    .update(ridgeSite, 0, 0, ridgeSite, 0)
    .find((b) => String(b.instances[0].motionId).includes("/apron/"));
  assert.ok(deck);
  const geometry = port.meshes.get(deck.mesh);
  assert.ok(geometry);
  const paint =
    deck.instances[0].model[13] + Math.max(...geometry.vertices.filter((_, i) => i % 12 === 1));
  const floor = Math.max(
    ...ridgeColliders()
      .filter(
        ({ center, size }) =>
          Math.abs(x - center[0]) < size[0] / 2 && Math.abs(z - center[2]) < size[2] / 2,
      )
      .map(({ center, size }) => center[1] + size[1] / 2),
  );
  assert.ok(Math.abs(paint - floor) < 0.005);
  site.destroy();
});
