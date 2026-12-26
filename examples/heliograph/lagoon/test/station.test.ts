import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import type { MaterialOptions, Mesh, MeshData } from "@crystal/renderer";
import { createLagoon, lagoonSite } from "../index.ts";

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
  const { lagoonColliders } = await import("../index.ts");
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
    assert.equal(tile.emissive, 0.82);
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
