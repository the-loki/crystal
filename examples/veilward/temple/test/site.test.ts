import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Material, Mesh, MeshData, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import type { Library } from "@crystal/scenery";
import { createTemple, templeSurfaceWGSL } from "../index.ts";

function stage(limit = Infinity) {
  const data = new Map<Mesh, MeshData>(),
    surfaces = new Map<Material, number>();
  const renderer: Pick<Renderer, "createMesh" | "createMaterial"> = {
    createMesh(d) {
      if (data.size === limit) throw Error("mesh budget");
      assert.ok(d.vertices.every(Number.isFinite));
      const mesh = {
        destroy() {
          data.delete(mesh);
        },
      };
      data.set(mesh, d);
      return mesh;
    },
    createMaterial({ variant = 0 } = {}) {
      assert.ok(variant >= 700 && variant < 750);
      const pbr = {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          surfaces.delete(pbr);
        },
      };
      surfaces.set(pbr, variant);
      return pbr;
    },
  };
  const art: Pick<Library, "surface"> = {
    surface(name, options) {
      assert.ok(["floor", "blocks", "moss"].includes(name));
      return { pbr: renderer.createMaterial(options), albedoMap: {} as GPUTextureView };
    },
  };
  return { data, renderer, art, surfaces };
}

function covered(triangles: Vec3[][], x: number, z: number) {
  function side(a: Vec3, b: Vec3) {
    return (b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2]);
  }
  return triangles.some(
    ([a, b, c]) => side(a, b) < 0.0001 && side(b, c) < 0.0001 && side(c, a) < 0.0001,
  );
}

test("The level walking surface covers the two courtyards and causeways without gaps", () => {
  const { art, renderer, data, surfaces } = stage();
  const memory = new Memory();
  const scene = createTemple(renderer, art, { memory });
  scene.update([0, 2, -30], 0);
  assert.ok(templeSurfaceWGSL.includes("materialVariant"));
  const ground: Vec3[][] = [];
  for (const { mesh, pbr, instances } of scene.batches) {
    assert.ok(pbr);
    if (surfaces.get(pbr) !== 700) continue;
    const part = data.get(mesh);
    assert.ok(part);
    for (const { model } of instances) {
      for (let i = 0; i < part.indices.length; i += 3) {
        const points = Array.from(part.indices.subarray(i, i + 3), (j) => {
          const v = part.vertices;
          return transformPoint(model, [v[j * 12], v[j * 12 + 1], v[j * 12 + 2]]);
        });
        if (points.every((p) => Math.abs(p[1]) < 0.0001)) ground.push(points);
      }
    }
  }
  for (let z = -31.98; z < 74; z += 0.39) {
    const r = Math.max(
      6,
      Math.sqrt(Math.max(0, 256 - z * z)),
      Math.sqrt(Math.max(0, 400 - (z - 54) ** 2)),
    );
    for (const x of [-0.996 * r, 0, 0.996 * r])
      if (z < 72 || Math.hypot(x, z - 54) < 19.96)
        assert.ok(covered(ground, x, z), JSON.stringify({ x, z }));
  }
  assert.ok(memory.usage().ram.used > 0);
  scene.destroy();
  scene.destroy();
  assert.equal(memory.usage().ram.used, 0);
  assert.equal(data.size, 0);
  assert.equal(surfaces.size, 0);
  assert.throws(() => scene.update([0, 0, 0], 1));
});
test("Broken balustrades frame the route without blocking fighters or low chase cameras", () => {
  const { renderer, art, data } = stage();
  const scene = createTemple(renderer, art);
  scene.update([0, 3, 18], 0.25);
  let left = 0,
    right = 0,
    deep = 0;
  for (const { mesh, instances, transparent } of scene.batches) {
    if (transparent) continue;
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        if (y < -20) deep++;
        if (y <= 0.085 || y >= 6) continue;
        const clear =
          (z > -32 && z < 39 && Math.abs(x) < 5.88) ||
          Math.hypot(x, z) < 15.88 ||
          Math.hypot(x, z - 54) < 19.88;
        if (clear) assert.fail(JSON.stringify({ x, y, z }));
        if (z > 16 && z < 33 && Math.abs(x) < 7.47 && y > 0.37 && y < 1.24) {
          if (x > 0) left++;
          else right++;
        }
      }
  }
  assert.ok(left > 100 && right > 100 && deep > 100);
  scene.destroy();
});
test("Inlaid navigation lines and court medallions sit below the combat warning plane", () => {
  const { renderer, art, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const seen = [false, false, false, false];
  for (const { mesh, pbr, instances } of scene.batches) {
    if (!pbr || surfaces.get(pbr) !== 703) continue;
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        if (y <= 0 || y >= 0.024 || Math.abs(x) > 4.8) continue;
        if (Math.abs(z + 25) < 2) seen[0] = true;
        if (Math.abs(z) < 2) seen[1] = true;
        if (Math.abs(z - 25) < 2) seen[2] = true;
        if (Math.abs(z - 54) < 2) seen[3] = true;
      }
  }
  assert.deepEqual(seen, [true, true, true, true]);
  scene.destroy();
});
test("Spired sanctuary and asymmetric side towers extend the skyline past the boss", () => {
  const { renderer, art, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  let height = 0,
    far = 0,
    east = 0,
    west = 0;
  for (const { mesh, pbr, instances } of scene.batches) {
    if (!pbr || surfaces.get(pbr) !== 704) continue;
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        if (z > 90 && Math.abs(x) < 15) height = Math.max(height, y);
        far = Math.max(far, z);
        if (y > 9 && z > 0 && z < 75) {
          if (x > 18) east++;
          if (x < -18) west++;
        }
      }
  }
  assert.ok(
    height > 54 && far > 116 && east > 100 && west > 100,
    JSON.stringify({ height, far, east, west }),
  );
  scene.destroy();
});
test("The great dial turns around a fixed rear axis and never advances in a paused frame", () => {
  const { art, renderer } = stage();
  const scene = createTemple(renderer, art);
  const eye: Vec3 = [0.5, 2, 31];
  function marks(time: number) {
    scene.update(eye, time);
    return scene.batches.flatMap(({ instances, revision }) =>
      instances
        .filter(
          (i) =>
            i.model[14] > 78 && i.model[14] < 93 && Math.abs(i.model[12]) < 0.1 && i.model[13] > 11,
        )
        .map((i) => ({ model: Array.from(i.model), revision })),
    );
  }
  const a = marks(1.23);
  assert.ok(a.length >= 2);
  assert.deepEqual(a, marks(1.23));
  const b = marks(2.6);
  assert.equal(a.length, b.length);
  assert.ok(b.some(({ model }, i) => Math.abs(model[0] - a[i].model[0]) > 0.002));
  assert.deepEqual(
    a.map((s) => s.model),
    marks(1.23).map((s) => s.model),
  );
  scene.destroy();
});
test("Two elevated sentinels flank the rear wheel clear of the arena", () => {
  const { art, renderer, data } = stage();
  const scene = createTemple(renderer, art);
  const sentinels = [0, 0];
  for (const { mesh, instances } of scene.batches) {
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      if (
        model[14] > 74 &&
        model[14] < 84 &&
        Math.abs(model[12]) > 15 &&
        Math.abs(model[12]) < 24
      ) {
        for (let i = 0; i < v.length; i += 12) {
          const [x, y] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
          if (y > 19 && Math.abs(x) > 14) sentinels[Number(x > 0)]++;
        }
      }
  }
  assert.ok(
    sentinels.every((n) => n > 600),
    JSON.stringify(sentinels),
  );
  scene.destroy();
});
test("Separate threshold pylons bracket the entry and both ends of the bridge", () => {
  const { art, renderer, data } = stage();
  const scene = createTemple(renderer, art);
  const z0 = [-17.36, 16.4, 33.1],
    seen = new Set<number>();
  for (const { mesh, instances } of scene.batches) {
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances) {
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        const index = z0.findIndex((at) => Math.abs(z - at) < 1.1);
        if (index >= 0 && Math.abs(x) > 6 && Math.abs(x) < 9.5 && y > 8.6)
          seen.add(2 * index + Number(x > 0));
      }
    }
  }
  assert.equal(seen.size, 6);
  scene.destroy();
});
test("Weathered prayer cloth moves with simulation time, preserving its anchor on pause and rewind", () => {
  const { art, renderer, surfaces } = stage();
  const scene = createTemple(renderer, art);
  function sample(time: number) {
    scene.update([0, 3, -30], time);
    return scene.batches.flatMap(({ pbr, instances, revision }) =>
      !pbr || surfaces.get(pbr) !== 705
        ? []
        : instances.map((i) => ({
            revision,
            anchored: Array.from(i.model.slice(12, 15)),
            sway: [i.model[4], i.model[6]],
          })),
    );
  }
  const a = sample(0);
  assert.ok(a.length >= 19);
  assert.deepEqual(a, sample(0));
  const b = sample(4);
  assert.deepEqual(
    a.map((i) => i.anchored),
    b.map((i) => i.anchored),
  );
  assert.notDeepEqual(
    a.map((i) => i.sway),
    b.map((i) => i.sway),
  );
  assert.deepEqual(
    a.map((i) => i.sway),
    sample(0).map((i) => i.sway),
  );
  scene.destroy();
});
test("Water from the flank spillways falls beyond the river plane without washing over the arena", () => {
  const { art, renderer, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  let lo = 0,
    hi = 0,
    left = 0,
    right = 0;
  for (const { mesh, pbr, instances, transparent, castShadow } of scene.batches) {
    if (!pbr || surfaces.get(pbr) !== 706) continue;
    assert.ok(transparent);
    assert.equal(castShadow, false);
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
        if (y < 0) continue;
        assert.ok(Math.abs(x) > 6.1 && Math.hypot(x, z) > 16 && Math.hypot(x, z - 54) > 20);
        if (x > 0) left++;
        else right++;
      }
  }
  assert.ok(left > 200 && right > 200 && lo <= -22 && hi > 8);
  scene.destroy();
});
test("Fern and moss colonies fringe all three approaches with trees growing off the combat floor", () => {
  const { art, renderer } = stage();
  const scene = createTemple(renderer, art);
  const near = scene.plants.filter(
    (p) => p.position[1] < 0.3 && (p.kind === "fern" || p.kind === "moss"),
  );
  assert.equal(scene.stats.plants, scene.plants.length);
  for (const z0 of [-26, 0, 24, 54]) {
    assert.ok(near.filter(({ position: [, , z] }) => Math.abs(z - z0) < 6).length > 6);
  }
  const trees = scene.plants.filter((p) => p.height > 8);
  assert.ok(trees.length > 5);
  for (const {
    position: [x, , z],
  } of trees)
    assert.ok(Math.abs(x) > 7.5 && Math.hypot(x, z) > 18 && Math.hypot(x, z - 54) > 22);
  scene.destroy();
});
test("Lantern haze frames the route, follows the camera and never casts a rectangular shadow", () => {
  const { art, renderer, surfaces } = stage();
  const scene = createTemple(renderer, art);
  scene.update([0, 3, -30], 0.2);
  const glow = scene.batches.find(({ pbr }) => pbr && surfaces.get(pbr) === 707);
  assert.ok(glow?.transparent && glow.castShadow === false && glow.instances.length > 12);
  const lamp = glow.instances[0];
  const m = lamp.model.slice();
  scene.update([8, 4, -22], 0.2);
  assert.deepEqual(lamp.model.slice(12), m.slice(12));
  assert.notDeepEqual(lamp.model.slice(0, 12), m.slice(0, 12));
  assert.ok(lamp.model.every(Number.isFinite));
  scene.update([m[12], m[13], m[14]], 0.2);
  assert.ok(lamp.model.every(Number.isFinite));
  scene.destroy();
});
test("Broken paving uses staggered joints and remains under the telegraph layer", () => {
  const { art, renderer, surfaces, data } = stage();
  const scene = createTemple(renderer, art);
  const joints = new Set<number>();
  for (const { mesh, pbr, instances } of scene.batches) {
    if (!pbr || surfaces.get(pbr) !== 708) continue;
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        assert.ok(y < 0.018);
        if (z >= -30 && z <= -20 && y > 0.001 && Math.abs(x) < 3.82) joints.add(Math.round(x * 10));
      }
  }
  assert.ok(joints.size >= 45, "too many paving joints line up through the approach");
  scene.destroy();
});
test("All dynamic transforms retain their storage during camera movement and rewinds", () => {
  const { art, renderer } = stage();
  const scene = createTemple(renderer, art);
  const models = scene.batches.flatMap((b) => b.instances.map((i) => i.model));
  for (const t of [0, 0.123, 839.24, 0.123]) {
    scene.update([t, 5, 1], t);
    let index = 0;
    for (const b of scene.batches)
      for (const i of b.instances) {
        assert.ok(i.model === models[index++], "animation reallocated matrix storage");
      }
  }
  scene.destroy();
});
test("Failed mesh creation and CPU budget denial release all acquired resources, disposal clears retained lists", () => {
  for (const threshold of [3, Infinity]) {
    const { art, renderer, data, surfaces } = stage(threshold);
    const memory = new Memory({ ram: 1 });
    assert.throws(
      () => createTemple(renderer, art, { memory }),
      threshold === 3 ? /mesh budget/ : /Temple transforms/,
    );
    assert.equal(memory.status().count, 0);
    assert.equal(data.size, 0);
    assert.equal(surfaces.size, 0);
  }
  const { art, renderer } = stage();
  const scene = createTemple(renderer, art);
  assert.equal(scene.stats.batches, scene.batches.length);
  scene.destroy();
  assert.equal(scene.batches.length, 0);
  assert.equal(scene.plants.length, 0);
});
test("Accounting reserves one matrix per unique retained transform, including shared stone and metal mounts", () => {
  const { art, renderer } = stage();
  const memory = new Memory();
  const scene = createTemple(renderer, art, { memory });
  const matrices = new Set(scene.batches.flatMap((b) => b.instances.map((i) => i.model)));
  assert.equal(memory.usage().ram.used, matrices.size * 64);
  scene.destroy();
});

test("The gatehouse hides the eye of the dial until the broken court opens onto the bridge", () => {
  const { renderer, art, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const walls: Vec3[][] = [];
  for (const { mesh, pbr, instances } of scene.batches) {
    if (!pbr || surfaces.get(pbr) !== 702) continue;
    const part = data.get(mesh);
    assert.ok(part);
    const { vertices, indices } = part;
    for (const { model } of instances) {
      const points = Array.from({ length: vertices.length / 12 }, (_, i) =>
        transformPoint(model, [vertices[12 * i], vertices[12 * i + 1], vertices[12 * i + 2]]),
      );
      for (let i = 0; i < indices.length; i += 3) {
        const tri = [points[indices[i]], points[indices[i + 1]], points[indices[i + 2]]];
        if (tri.every(([x, , z]) => Math.abs(x) < 24 && z > 10 && z < 72)) walls.push(tri);
      }
    }
  }
  function hidden(eye: number) {
    // Project the ray from the chase camera to the centre of the great dial.
    const lift = (17.7 - 2.491) / (86 - eye);
    return walls.some((tri) => {
      if (tri.every(([, , z]) => z <= eye)) return false;
      const [a, b, c] = tri.map(([x, y, z]) => [
        x + (0.512 * (86 - z)) / (86 - eye),
        y - 2.491 - lift * (z - eye),
      ]);
      const cross = (p: number[], q: number[]) => p[0] * q[1] - p[1] * q[0];
      const sides = [cross(a, b), cross(b, c), cross(c, a)];
      return sides.every((s) => s > 0) || sides.every((s) => s < 0);
    });
  }
  assert.deepEqual([-30.31, -12.31, 20, 38].map(hidden), [true, true, false, false]);
  scene.destroy();
});

test("The west gallery shelters the edge of the court while the eastern side opens to the sky", () => {
  const { renderer, art, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const sheltered = new Set<number>();
  for (const { mesh, pbr, instances } of scene.batches) {
    if (!pbr || surfaces.get(pbr) !== 704) continue;
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        if (Math.abs(z) > 9 || Math.hypot(x, z) > 14.5) continue;
        assert.ok(x < 0 && y > 6.15);
        if (y < 11) sheltered.add(Math.floor(z / 4));
      }
  }
  assert.ok([-2, -1, 0, 1].every((n) => sheltered.has(n)));
  scene.destroy();
});

test("The overshot wheel keeps its axle fixed and turns down with the water on a reversible clock", () => {
  const { renderer, art, data } = stage();
  const scene = createTemple(renderer, art);
  const sample = (time: number) => scene.update([0, 3, 18], time);
  sample(0);
  const wheel = scene.batches.find(
    (b) =>
      b.revision &&
      b.instances.length === 1 &&
      b.instances[0].model[12] > 8 &&
      b.instances[0].model[14] < 25,
  );
  assert.ok(wheel);
  const v = data.get(wheel.mesh)?.vertices;
  assert.ok(v);
  const model = wheel.instances[0].model;
  const mark = () => transformPoint(model, [0, 0, 4.5]);
  const start = mark();
  sample(1);
  const later = mark();
  assert.ok(later[1] < start[1]);
  assert.equal(start[0], later[0]);
  const version = wheel.revision;
  sample(1);
  assert.equal(wheel.revision, version);
  for (let i = 0; i < v.length; i += 12) {
    const [x, , z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
    assert.ok(x > 7.89 && z > 16 && z < 28);
  }
  sample(0);
  assert.deepEqual(mark(), start);
  scene.destroy();
});

test("Broken springers at the far end of the bridge leave a gap across the central axis", () => {
  const { renderer, art, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const nearest = [8, 8];
  for (const { mesh, pbr, instances } of scene.batches) {
    if (!pbr || surfaces.get(pbr) !== 701) continue;
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        if (Math.abs(z - 33.1) > 1.6 || y < 6.1 || y > 11) continue;
        const side = Number(x > 0);
        nearest[side] = Math.min(nearest[side], Math.abs(x));
      }
  }
  assert.ok(nearest.every((x) => x > 1.31 && x < 5.61) && Math.abs(nearest[0] - nearest[1]) > 1);
  scene.destroy();
});

test("Wet boards carry the bridge between the two gates and the last court has a cut-stone dial", () => {
  const { renderer, art, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const planks = new Set<number>(),
    rings = new Set<number>();
  for (const { mesh, pbr, instances } of scene.batches) {
    if (!pbr) continue;
    const kind = surfaces.get(pbr);
    if (kind !== 709 && kind !== 708) continue;
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        if (y <= 0.0001) continue;
        assert.ok(y < 0.018);
        if (kind === 709) {
          assert.ok(Math.abs(x) < 4 && z > 16.4 && z < 34);
          planks.add(Math.floor(z));
        } else if (z > 42) {
          const r = Math.hypot(x, z - 54);
          if (r > 2.51) rings.add(Math.round(r * 10));
        }
      }
  }
  assert.ok(planks.size >= 17);
  assert.ok(rings.size >= 8);
  scene.destroy();
});

test("Windrows of fallen leaves hug the gutters and courtyard edges below the warning rings", () => {
  const { renderer, art, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const leaves = scene.batches.find(({ pbr }) => pbr && surfaces.get(pbr) === 710);
  assert.ok(leaves);
  const v = data.get(leaves.mesh)?.vertices;
  assert.ok(v);
  const zones = new Set<string>();
  for (const { model } of leaves.instances) {
    for (let i = 0; i < v.length; i += 12) {
      const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
      assert.ok(y > 0.002 && y < 0.025);
      assert.ok(Math.hypot(x, z) > 5.6 && Math.hypot(x, z - 54) > 10.6);
      if (z < -16 || (z > 16 && z < 34)) {
        assert.ok(Math.abs(x) > 1.84 && Math.abs(x) < 6.14);
        zones.add((z < 0 ? "entry" : "bridge") + Math.sign(x));
      } else zones.add(z < 16 ? "court" : "arena");
    }
  }
  assert.equal(zones.size, 6);
  scene.destroy();
});

test("Ruined meridian ribs frame the upper sanctuary and its curved steps end outside the combat floor", () => {
  const { renderer, art, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const top = [0, 0],
    tiers = new Set<number>();
  for (const { mesh, pbr, instances } of scene.batches) {
    if (!pbr || surfaces.get(pbr) !== 702) continue;
    const v = data.get(mesh)?.vertices;
    assert.ok(v);
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        if (z < 62 || z > 68 || Math.abs(x) > 21) continue;
        if (y > 8) {
          assert.ok(Math.abs(x) > 5.7);
          const side = Number(x > 0);
          top[side] = Math.max(top[side], y);
        }
        if (y > 0.1 && y < 1.9 && Math.hypot(x, z - 54) > 20.6) tiers.add(Math.floor(y * 4));
      }
  }
  assert.ok(Math.min(...top) > 12 && Math.max(...top) > 17);
  assert.ok(tiers.size >= 4);
  scene.destroy();
});

test("The gatehouse occludes the skyline before the tower roofs reach the fragment shader", () => {
  const { renderer, art, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const roofs = scene.batches.filter(({ pbr }) => pbr && surfaces.get(pbr) === 704);
  const gate = roofs.findIndex(({ instances }) =>
    instances.some(({ model }) => Math.abs(model[14] - 16.4) < 0.1),
  );
  const skyline = roofs.findIndex(({ instances }) => instances.some(({ model }) => model[14] > 90));
  assert.ok(gate >= 0 && gate < skyline);
  scene.destroy();
});

test("Only the solid walkway casts the shadow of the thin pavement and inlaid decking", () => {
  const { renderer, art, surfaces } = stage();
  const scene = createTemple(renderer, art);
  for (const { pbr, castShadow } of scene.batches) {
    if (!pbr) continue;
    const kind = surfaces.get(pbr);
    if (kind === 700) assert.ok(castShadow);
    if (kind === 708 || kind === 709) assert.equal(castShadow, false);
  }
  scene.destroy();
});

test("the rear mechanism follows wing extension even when the time sample is unchanged", () => {
  const { art, renderer } = stage();
  const scene = createTemple(renderer, art);
  function face(extension: number) {
    scene.update([0, 2, 47], 35, extension);
    return scene.batches.flatMap(({ instances }) =>
      instances
        .filter((i) => i.model[14] === 86 && i.model[13] > 10)
        .map(({ model, parameter }) => ({ model: Array.from(model), light: parameter ?? 0 })),
    );
  }
  const dawn = face(0),
    eclipse = face(1);
  assert.ok(dawn.length >= 5);
  assert.ok(dawn.every((i) => i.light === 0));
  assert.ok(eclipse.filter((i) => i.light > 0.8).length >= 5);
  assert.ok(eclipse.filter((i, k) => Math.abs(i.model[0] - dawn[k].model[0]) > 0.2).length >= 2);
  assert.deepEqual(face(0), dawn);
  scene.destroy();
});

test("the lip splits into narrow streams which fan out under gravity within the water mesh budget", () => {
  const { art, renderer, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const water = scene.batches.filter(({ pbr }) => pbr && surfaces.get(pbr) === 706);
  assert.equal(water.length, 1);
  const flows = water[0].instances;
  assert.equal(new Set(flows.map((m) => m.metallic)).size, flows.length);
  for (const jet of flows) {
    const acceleration = (jet.roughness ?? 0) ** 2 * jet.model[5] * 2;
    assert.ok(Math.abs(acceleration - 9.81) < 1e-5);
  }
  const sheet = data.get(water[0].mesh);
  assert.ok(sheet);
  assert.ok(sheet.indices.length / 3 <= 4760);
  const starters = new Set<number>();
  let top = 0,
    base = 0;
  const v = sheet.vertices;
  for (let i = 0; i < v.length; i += 12) {
    if (v[i + 7] === 0) {
      top = Math.max(top, Math.abs(v[i]));
      if (v[i + 6] === 0) starters.add(v[i]);
    }
    if (v[i + 7] === 1) base = Math.max(base, Math.abs(v[i]));
    assert.ok(Math.abs(v[i + 1] + v[i + 7] ** 2) < 1e-6);
  }
  assert.ok(starters.size > 10);
  assert.ok(top < 0.5 && base > top + 0.11);
  scene.destroy();
});

test("the two seal breaks and the last blow release separate groups of votives outside the camera path", () => {
  const { art, renderer, data, surfaces } = stage();
  const scene = createTemple(renderer, art);
  const lights = scene.batches.find((row) => row.pbr && surfaces.get(row.pbr) === 711);
  assert.ok(lights);
  const mesh = data.get(lights.mesh);
  assert.ok(mesh);
  assert.ok(mesh.indices.length / 3 < 960);
  const snapshot = (ages: Vec3) => {
    scene.update([1, 3, 21], 7.23, 0, ages);
    const groups: number[][] = [[], [], []];
    for (const { model } of lights.instances) {
      const [x, y, z] = model.subarray(12, 15);
      groups[z < 33 ? 0 : z < 54 ? 1 : 2].push(y);
      if (y < 6) assert.ok(Math.abs(x) > 6.17 && Math.hypot(x, z - 54) > 20.19);
    }
    return groups;
  };
  const closed = snapshot([0, 0, 0]);
  const sleepingRevision = lights.revision;
  scene.update([1, 3, 21], 8.13, 0, [0, 0, 0]);
  assert.equal(lights.revision, sleepingRevision);
  assert.ok(closed.every((group) => group.length >= 12 && Math.max(...group) < 2.4));
  const a = snapshot([5, 0, 0]);
  assert.deepEqual(a.slice(1), closed.slice(1));
  const b = snapshot([5, 5, 0]);
  assert.deepEqual(b[2], closed[2]);
  const c = snapshot([5, 5, 5]);
  assert.ok(c.every((group) => Math.min(...group) > 3.6));
  for (let i = 0; i < 90; i++) {
    const t = i / 12;
    scene.update([0, 1.4, 28], t, 0, [t, t, t]);
    for (const { model } of lights.instances) {
      const [x, y, z] = model.subarray(12, 15);
      if (y > 6.73) continue;
      const radius = 0.34 * model[10];
      assert.ok(Math.abs(x) - radius > 5.88);
      assert.ok(Math.hypot(x, z - 54) - radius > 19.88);
    }
  }
  assert.deepEqual(snapshot([5, 5, 5]), c);
  const revision = lights.revision;
  assert.deepEqual(snapshot([5, 5, 5]), c);
  assert.equal(lights.revision, revision);
  assert.deepEqual(snapshot([0, 0, 0]), closed);
  scene.destroy();
});
