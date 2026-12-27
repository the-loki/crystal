import assert from "node:assert/strict";
import { test } from "node:test";
import { type MeshPart, merge, transformPoint } from "@crystal/geometry";
import type { Instance, MaterialOptions, Mesh, MeshData } from "@crystal/renderer";
import { arch } from "../../terrain/sandstone.ts";
import { assertDistinctFaces } from "../../test/faces.ts";
import { createLagoon, lagoonColliders, lagoonSite } from "../index.ts";

function recorder(failAt = Infinity) {
  let count = 0;
  const meshes = new Map<Mesh, MeshData>();
  const variants: number[] = [];
  function handle() {
    if (count + 1 === failAt) throw new Error("Upload failed");
    count++;
    return {
      destroy() {
        count--;
      },
    };
  }
  return {
    meshes,
    variants,
    live: () => count,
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
const water = () => -24;
const eye = [4560, 60, 3040] as const;

test("the watch platforms face the passage and put both signal houses in the flight scene", () => {
  const port = recorder(),
    lagoon = createLagoon(port, water);
  try {
    const rows = lagoon
      .update(eye, 6, 0, eye)
      .filter((b) => String(b.instances[0]?.motionId).includes("/narrows/"));
    assert.ok(rows.length >= 3 && rows.length <= 5);
    const hulls = lagoonColliders();
    for (const s of [-1, 1]) {
      const anchor = arch(124 * s, 64, 109);
      assert.ok(hulls.some((h) => h.center.every((v, k) => Math.abs(v - anchor[k]) < 1)));
    }
    for (const row of rows) {
      const data = port.meshes.get(row.mesh);
      assert.ok(data);
      for (let i = 0; i < data.vertices.length; i += 12)
        if (Math.abs(data.vertices[i]) < 62 && data.vertices[i + 1] < 122)
          assert.fail("the arch passage is obstructed");
    }
  } finally {
    lagoon.destroy();
  }
});

test("The lagoon keeps the observation dome, wheel blades and works glazing at distinct depths", () => {
  const port = recorder(),
    lagoon = createLagoon(port, water);
  try {
    const structures = new Map<Instance["model"], MeshPart[]>();
    for (const { mesh, instances } of lagoon.update(eye, 2, 0, eye)) {
      if (mesh === lagoon.water.mesh) continue;
      const data = port.meshes.get(mesh);
      assert.ok(data);
      const { model } = instances[0];
      const parts = structures.get(model) ?? [];
      parts.push({ mesh: data });
      structures.set(model, parts);
    }
    for (const parts of structures.values()) assertDistinctFaces(merge(parts), 0.1);
  } finally {
    lagoon.destroy();
  }
});

test("the tide observatory leaves a clear flight cylinder over the receiver", () => {
  const port = recorder(),
    lagoon = createLagoon(port, water);
  assert.deepEqual(lagoonSite, [4500, 8, 2800]);
  const [x, y, z] = lagoonSite;
  let height = -Infinity,
    center = -Infinity,
    triangles = 0;
  for (const { mesh, instances } of lagoon.update(eye, 2, 0, eye)) {
    const data = port.meshes.get(mesh);
    assert.ok(data);
    const { vertices: v, indices } = data;
    triangles += (indices.length / 3) * instances.length;
    assert.ok(v.every(Number.isFinite));
    assert.ok(indices.every((i) => i < v.length / 12));
    for (const { model } of instances) {
      for (let i = 0; i < v.length; i += 12) {
        const [px, py, pz] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        height = Math.max(height, py);
        if (Math.hypot(px - x, pz - z) < 35) center = Math.max(center, py);
      }
    }
  }
  assert.ok(height >= 110 && height < 210, "the main tide instrument needs a distant silhouette");
  assert.ok(center > 4 && center < y, "the scanning deck must remain below the flight path");
  assert.ok(triangles < 780000);
  assert.ok(port.variants.every((id) => id >= 1500 && id < 1600));
  lagoon.destroy();
});

test("activation lights the dock without new uploads or shadow invalidation", () => {
  const port = recorder(),
    lagoon = createLagoon(port, water);
  const first = lagoon.update(eye, 0, 0, eye);
  const uploads = port.meshes.size;
  const lamp = first
    .flatMap((b) => b.instances)
    .find((i) => String(i.motionId).includes("/dock/lamp/"));
  assert.ok(lamp);
  const idle = lamp.emissive ?? 0;
  const casters = first.filter((b) => b.castShadow);
  assert.ok(casters.length > 0 && casters.every((b) => b.revision === 0));
  const after = lagoon.update(eye, 11, 1, eye);
  assert.equal(after, first);
  assert.ok((lamp.emissive ?? 0) > idle + 3);
  assert.ok(casters.every((b) => b.revision === 0));
  assert.equal(uploads, port.meshes.size);
  assert.throws(() => lagoon.update(eye, Number.NaN, 1, eye), RangeError);
  assert.throws(() => lagoon.update(eye, 12, -1, eye), RangeError);
  lagoon.destroy();
  lagoon.destroy();
  assert.equal(port.live(), 0);
  assert.throws(() => lagoon.update(eye, 0, 0, eye), /released/);
});

test("an interrupted lagoon upload releases resources already owned", () => {
  const port = recorder(6);
  assert.throws(() => createLagoon(port, water), /Upload failed/);
  assert.equal(port.live(), 0);
});

test("the evaporation beds form staggered banks within the deep reserve", () => {
  const port = recorder(),
    lagoon = createLagoon(port, water);
  const beds = lagoon
    .update(eye, 2, 0, eye)
    .filter((b) => String(b.instances[0].motionId).includes("/brine/"));
  let area = 0;
  const salts = new Set<number>();
  for (const { mesh, instances } of beds) {
    const data = port.meshes.get(mesh);
    assert.ok(data);
    const { vertices: v, indices } = data;
    for (const { model } of instances) {
      const point = (i: number) => {
        const j = indices[i] * 12;
        salts.add(v[j + 8]);
        return transformPoint(model, [v[j], v[j + 1], v[j + 2]]);
      };
      for (let i = 0; i < indices.length; i += 3) {
        const a = point(i),
          b = point(i + 1),
          c = point(i + 2);
        assert.ok(a[1] > 0.2 && a[1] < 2);
        assert.ok(Math.hypot(a[0] - 4500, a[2] - 2800) < 930);
        const normal = (b[2] - a[2]) * (c[0] - a[0]) - (c[2] - a[2]) * (b[0] - a[0]);
        assert.ok(normal > 0);
        area += normal * 0.5;
      }
    }
  }
  assert.ok(area > 180000 && area < 510000);
  assert.ok(salts.size >= 6);
  lagoon.destroy();
});

test("paired lift wheels retain their axles and turn without dirtying sun pages", () => {
  const port = recorder(),
    lagoon = createLagoon(port, water);
  const wheels = lagoon
    .update(eye, 0, 0, eye)
    .filter((b) => String(b.instances[0].motionId).includes("/wheel/"));
  assert.ok(wheels.length > 0 && wheels.every((b) => !b.castShadow));
  const shafts = wheels[0].instances.map((i) => i.model);
  assert.ok(shafts.length >= 2);
  const initial = shafts.map((m) => m.slice());
  lagoon.update(eye, 0.33, 1, eye);
  for (const [i, m] of shafts.entries()) {
    assert.deepEqual(m.slice(12), initial[i].slice(12));
    assert.notDeepEqual(m, initial[i]);
    assert.ok(m.every(Number.isFinite));
  }
  lagoon.destroy();
});

test("service barges, booms and pontoons receive bounded hulls clear of the approach", async () => {
  const hulls = lagoonColliders();
  assert.ok(hulls.length < 180);
  for (const { center, size, yaw = 0 } of hulls) {
    assert.ok([...center, ...size, yaw].every(Number.isFinite));
    assert.ok(size.every((n) => n > 0));
  }
  function hits(x: number, y: number, z: number) {
    return hulls.some(({ center: [cx, cy, cz], size: [w, h, d], yaw = 0 }) => {
      const u = x + 4500 - cx,
        v = z + 2800 - cz;
      const a = Math.cos(yaw),
        b = Math.sin(yaw);
      return (
        Math.abs(a * u - b * v) <= 0.5 * w &&
        Math.abs(y - cy) <= 0.5 * h &&
        Math.abs(b * u + a * v) <= 0.5 * d
      );
    });
  }
  assert.ok(hits(0, 5, 0));
  assert.ok(hits(-145, 24, -58));
  assert.ok(hits(-76, 4, -30));
  assert.ok(hits(246, 3, -145));
  assert.ok(hits(246, 52, -145));
  assert.ok(hits(163, 22, -176));
  assert.ok(hits(248, 1, -354));
  for (let z = 0; z <= 920; z += 5)
    for (let x = -30; x <= 30; x += 5) {
      assert.ok(!hits(x, 8, z));
      assert.ok(!hits(x, 35, z));
      assert.ok(!hits(x, 98, z));
    }
});

test("the moving grab follows its jib in world space", () => {
  const port = recorder(),
    lagoon = createLagoon(port, water);
  let low = Infinity,
    high = -Infinity;
  for (let t = 0; t <= 36; t += 2) {
    const grab = lagoon
      .update(eye, t, 1, eye)
      .find((b) => String(b.instances[0].motionId).includes("/haul/"));
    assert.ok(grab && !grab.castShadow);
    const { model } = grab.instances[0];
    assert.equal(model[13], 46);
    assert.equal(model[14], 2655);
    low = Math.min(low, model[12]);
    high = Math.max(high, model[12]);
  }
  assert.ok(low > 4762 && high < 4818 && high - low > 49);
  lagoon.destroy();
});

test("paired channel marks heave around their moorings and leave a sixty metre run-in", () => {
  const port = recorder(),
    lagoon = createLagoon(port, water);
  const markers = lagoon
    .update(eye, 0, 0, eye)
    .filter((b) => String(b.instances[0].motionId).includes("/buoy/"));
  assert.ok(markers.length > 0 && markers.every((b) => !b.castShadow));
  const buoys = markers[0].instances.map((i) => i.model);
  assert.ok(buoys.length >= 16 && buoys.length < 70);
  const initial = buoys.map((m) => m.slice());
  lagoon.update(eye, 1.7, 0.4, eye);
  for (const [i, m] of buoys.entries()) {
    assert.ok(Math.abs(m[12] - 4500) > 32);
    assert.equal(m[12], initial[i][12]);
    assert.equal(m[14], initial[i][14]);
    assert.notEqual(m[13], initial[i][13]);
    assert.ok(Math.abs(m[13]) < 0.4);
  }
  lagoon.destroy();
});

test("wind reuses the water batch and preserves the current flight when rejected", () => {
  const port = recorder();
  const lagoon = createLagoon(port, water);
  try {
    const batches = lagoon.update(eye, 0, 0, eye);
    const uploads = port.meshes.size;
    const tile = lagoon.water.instances[0];
    assert.equal(tile.metallic ?? 0, 0);
    const surface = lagoon.update(eye, 0.1, 0.82, eye, 0.36);
    assert.equal(surface, batches);
    assert.equal(tile.metallic, 0.36);
    assert.equal(tile.parameter, 0.82);
    assert.equal(tile.emissive ?? 0, 0);
    for (const invalid of [-0.05, 1.1, Number.NaN]) {
      assert.throws(() => lagoon.update(eye, 1, 0, eye, invalid), RangeError);
      assert.equal(tile.metallic, 0.36);
    }
    lagoon.update(eye, 0.2, 0, eye);
    assert.equal(tile.metallic ?? 0, 0);
    assert.equal(port.meshes.size, uploads);
  } finally {
    lagoon.destroy();
  }
});

test("the unmanned sampler clears the channel, stays afloat and repeats after a seek", () => {
  const port = recorder();
  const lagoon = createLagoon(port, water);
  try {
    const subject = (time: number) => {
      const moving = lagoon
        .update(eye, time, 0, eye)
        .filter((b) => String(b.instances[0].motionId).includes("/sampler/"));
      assert.ok(moving.length >= 2 && moving.every((b) => !b.castShadow));
      const first = moving[0].instances[0].model;
      for (const batch of moving) assert.deepEqual(batch.instances[0].model, first);
      return first.slice();
    };
    const initial = subject(0);
    let prev = initial;
    for (let tick = 1; tick <= 84 * 4; tick++) {
      const next = subject(tick / 4);
      const dx = next[12] - prev[12],
        dz = next[14] - prev[14];
      const speed = 4 * Math.hypot(dx, dz);
      assert.ok(speed > 10 && speed < 13);
      assert.ok((next[8] * dx + next[10] * dz) * 4 > speed * 0.997, "The skiff moved sideways");
      assert.ok(next[12] < 4300 && next[14] > 3060);
      assert.ok(Math.abs(next[13]) < 0.22);
      prev = next;
    }
    assert.deepEqual(subject(0), initial);
    assert.ok(Math.hypot(prev[12] - initial[12], prev[14] - initial[14]) < 0.005);
  } finally {
    lagoon.destroy();
    assert.equal(port.live(), 0);
  }
});

test("a blocked patrol route disables the survey boat and its wash together", () => {
  const port = recorder();
  const lagoon = createLagoon(port, (x, z) => (Math.hypot(x - 4296, z - 3230) < 15 ? 1 : -24));
  try {
    assert.ok(!port.variants.includes(1511));
    const rows = lagoon.update(eye, 0, 0, eye);
    assert.ok(!rows.some((row) => String(row.instances[0].motionId).includes("/sampler/")));
  } finally {
    lagoon.destroy();
  }
});

test("the twin bows have no exposed mesh boundaries above water", () => {
  const port = recorder();
  const lagoon = createLagoon(port, water);
  try {
    const hull = lagoon
      .update(eye, 0, 0, eye)
      .find((b) => String(b.instances[0].motionId).includes("/sampler/enamel"));
    assert.ok(hull);
    const geometry = port.meshes.get(hull.mesh);
    assert.ok(geometry);
    const { vertices: v, indices } = geometry;
    const edges = new Map<string, number>();
    const key = (i: number) => `${v[i].toFixed(4)}:${v[i + 1].toFixed(4)}:${v[i + 2].toFixed(4)}`;
    for (let i = 0; i < indices.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const a = 12 * indices[i + k],
          b = 12 * indices[i + ((k + 1) % 3)];
        if (v[a + 2] < 4.34 || v[b + 2] < 4.34) continue;
        const edge = [key(a), key(b)].sort().join("/");
        if (key(a) !== key(b)) edges.set(edge, (edges.get(edge) ?? 0) + 1);
      }
    assert.ok(edges.size > 20 && [...edges.values()].every((n) => n === 2), "Open bow");
  } finally {
    lagoon.destroy();
  }
});

test("the patrol hulls cover the angled hoist and spar on every pass", async () => {
  const { boatAt, samplerHulls } = await import("../index.ts");
  const port = recorder(),
    lagoon = createLagoon(port, water);
  try {
    const time = 7.97;
    const { position } = boatAt(time);
    let covered = 0;
    for (const row of lagoon.update(eye, time, 0, eye)) {
      const item = row.instances[0];
      if (!String(item.motionId).includes("/sampler/")) continue;
      const mesh = port.meshes.get(row.mesh);
      assert.ok(mesh);
      assert.ok(Math.abs(item.model[12] - position[0]) < 0.001);
      for (let i = 0; i < mesh.vertices.length; i += 12) {
        const inside = samplerHulls.some(({ center, size }) =>
          center.every((x, axis) => Math.abs(mesh.vertices[i + axis] - x) <= size[axis] / 2),
        );
        if (!inside) assert.fail(`Uncovered point ${mesh.vertices.slice(i, i + 3)}`);
        covered++;
      }
    }
    assert.ok(covered > 100);
  } finally {
    lagoon.destroy();
  }
});

test("pelican draw calls reuse five moving sections and vanish away from the lake", () => {
  const port = recorder(),
    lagoon = createLagoon(port, water);
  const craft = [0, 6000, 0] as const;
  const tick = (where: readonly [number, number, number], time: number) =>
    lagoon
      .update(where, time, 0, craft)
      .filter((b) => String(b.instances[0].motionId).includes("/pelican/"));
  const close = [4282, 9, 3128] as const;
  try {
    const near = tick(close, 18);
    assert.equal(near.length, 5);
    assert.ok(near.every((b) => b.instances.length === 11 && !b.castShadow));
    const uploads = port.meshes.size;
    const ids = near.flatMap((b) => b.instances.map((item) => item.motionId));
    assert.equal(new Set(ids).size, ids.length);
    const pose = near.map((b) => b.instances[2].model.slice());
    const next = tick(close, 18.17);
    assert.deepEqual(
      next.flatMap((b) => b.instances.map((i) => i.motionId)),
      ids,
    );
    for (const [i, batch] of next.entries()) assert.notDeepEqual(batch.instances[2].model, pose[i]);
    assert.equal(tick([0, 5500, 0], 90).length, 0);
    const distant = tick([4282, 301, 3128], 18);
    assert.equal(distant.length, 5);
    assert.notEqual(near[0].mesh, distant[0].mesh);
    assert.deepEqual(
      tick(close, 18).map((b) => b.instances[2].model),
      pose,
    );
    assert.equal(port.meshes.size, uploads);
  } finally {
    lagoon.destroy();
    assert.equal(port.live(), 0);
  }
});

test("low flyers project wing tips onto the water without invalidating shadow pages", async () => {
  const { sun } = await import("../../atmosphere.ts");
  const port = recorder(),
    lagoon = createLagoon(port, water);
  try {
    const rows = lagoon.update([4282, 9, 3128], 18, 0, [0, 6000, 0]);
    const shadows = rows.find((row) => String(row.instances[0].motionId).includes("/silhouette/"));
    assert.ok(shadows?.transparent && !shadows.castShadow);
    const bodies = rows.find((row) => String(row.instances[0].motionId).includes("/pelican/"));
    assert.ok(bodies);
    const location = bodies.instances[0].model;
    const shade = shadows.instances[0].model;
    assert.ok(shade[13] > 0 && shade[13] < 0.03);
    for (const j of [0, 2])
      assert.ok(
        Math.abs(shade[12 + j] - location[12 + j] + (location[13] * sun[j]) / sun[1]) < 0.002,
      );
    const sky = lagoon.update([4282, 9, 3128], 18, 0, [4282, 3, 3128]);
    assert.ok(!sky.some((row) => String(row.instances[0].motionId).includes("/silhouette/")));
  } finally {
    lagoon.destroy();
  }
});

test("local spray coordinates, two bright hull IDs and a life ring share the four patrol draws", () => {
  const port = recorder();
  const lagoon = createLagoon(port, water);
  try {
    const moving = lagoon
      .update(eye, 0, 0, eye)
      .filter((b) => String(b.instances[0].motionId).includes("/sampler/"));
    assert.equal(moving.length, 4);
    assert.ok(port.variants.includes(1514), "Missing hull paint");
    const hull = moving.find((b) => String(b.instances[0].motionId).includes("enamel"));
    assert.ok(hull);
    const mesh = port.meshes.get(hull.mesh);
    assert.ok(mesh);
    const ends = [0, 0],
      letters = [0, 0],
      ring = [0, 0];
    const v = mesh.vertices;
    for (let i = 0; i < v.length; i += 12) {
      const x = v[i],
        y = v[i + 1],
        z = v[i + 2];
      const side = x < 0 ? 0 : 1;
      if (Math.abs(v[i + 6]) > 3.9) ends[z < 0 ? 0 : 1]++;
      if (
        Math.abs(x) > 1.14 &&
        y > 1.15 &&
        y < 1.45 &&
        Math.abs(z - 0.34) < 0.52 &&
        v[i + 10] > 0.7
      )
        letters[side]++;
      if (z < -2.79 && z > -2.95 && x > 0.05 && x < 0.69 && y > 0.88 && y < 1.5 && v[i + 8] > 0.7)
        ring[v[i + 10] > 0.6 ? 1 : 0]++;
    }
    assert.ok(
      ends.every((v) => v > 20),
      "The salt mask must span both ends in local metres",
    );
    assert.ok(
      letters.every((v) => v > 70),
      "ID missing above one rail",
    );
    assert.ok(
      ring.every((v) => v > 24),
      "Missing red and white stripes on the aft life ring",
    );
  } finally {
    lagoon.destroy();
  }
});
