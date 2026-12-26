import assert from "node:assert/strict";
import { test } from "node:test";
import { transform } from "@crystal/geometry";
import type { MaterialOptions, MeshData } from "@crystal/renderer";
import { deck, profile, side } from "../body.ts";
import { carRestHeight, createCar, groupCars } from "../index.ts";

function recorder() {
  const meshes: MeshData[] = [],
    variants: number[] = [],
    materials: MaterialOptions[] = [];
  let alive = 0;
  function handle() {
    alive++;
    return {
      destroy() {
        alive--;
      },
    };
  }
  return {
    meshes,
    variants,
    materials,
    alive: () => alive,
    createMesh(data: MeshData) {
      meshes.push(data);
      return handle();
    },
    createMaterial(options: MaterialOptions = {}) {
      const { variant = 0 } = options;
      materials.push(options);
      variants.push(variant);
      return { ...handle(), masked: false, maskRevision: 0, invalidateMask() {} };
    },
  };
}

test("The hero follows the wheelbase and chassis datum and releases shared models only after the final car", () => {
  const renderer = recorder();
  const hero = createCar(renderer, { id: "one" });
  hero.update(transform([0, carRestHeight, 0]));
  const baseline = renderer.alive();
  assert.ok(baseline > 0 && renderer.variants.every((v) => v >= 300 && v < 400));
  const wheels = hero.batches.find((batch) => batch.instances.length === 4);
  assert.ok(wheels);
  const positions = wheels.instances.map(({ model: m }) =>
    [m[12], m[13], m[14]].map((x) => Math.round(x * 100)),
  );
  assert.deepEqual(positions, [
    [80, 35, 140],
    [-80, 35, 140],
    [80, 35, -140],
    [-80, 35, -140],
  ]);
  const second = createCar(renderer, { id: "two", paint: [0.1, 0.3, 1] });
  assert.equal(renderer.alive(), baseline);
  hero.destroy();
  hero.destroy();
  assert.equal(renderer.alive(), baseline);
  second.destroy();
  assert.equal(renderer.alive(), 0);
});

test("The shell is a symmetric low and wide coupe with real wheel wells", () => {
  const device = recorder();
  const car = createCar(device);
  const shell = device.meshes[device.variants.indexOf(300)];
  assert.ok(shell);
  const data = shell.vertices;
  let height = -100,
    half = 0,
    front = -100,
    rear = 100;
  for (let i = 0; i < data.length; i += 12) {
    const x = data[i],
      y = data[i + 1],
      z = data[i + 2];
    half = Math.max(half, Math.abs(x));
    height = Math.max(height, y);
    front = Math.max(front, z);
    rear = Math.min(rear, z);
    if (Math.abs(x) > 0.7 && y > 0.14) {
      const r = Math.hypot(y - 0.35, Math.abs(z) - 1.4);
      assert.ok(r > 0.355, `Tire collision at ${[x, y, z]}`);
    }
  }
  assert.ok(half > 0.96 && half < 1.2);
  assert.ok(height > 1.12 && height < 1.27);
  assert.ok(front > 2.2 && rear < -2.2);
  car.destroy();
});

test("Wheel spokes follow Jolt spin, brake calipers stay upright and frame updates reuse matrices", () => {
  const device = recorder();
  const car = createCar(device);
  const all = car.batches.filter((b) => b.instances.length === 4);
  assert.ok(all.length >= 4);
  const base = transform([0, carRestHeight, 0]);
  const matrices = all.map((b) => b.instances[0].model);
  const pose = {
    position: [0.8, -0.65, 1.4],
    rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
  } as const;
  car.update(base, [pose, pose, pose, pose]);
  for (const [i, b] of all.entries()) assert.equal(b.instances[0].model, matrices[i]);
  assert.equal(matrices.filter((m) => m[5] > 0.99).length, 1);
  assert.equal(matrices.filter((m) => m[6] > 0.99).length, 3);
  car.destroy();
});

test("Brake and throttle responses are independent and clipped without rebuilding the scene", () => {
  const renderer = recorder(),
    car = createCar(renderer);
  const base = transform([0, carRestHeight, 0]);
  const levels = () => car.batches.map((b) => b.instances[0].emissive ?? 0);
  const idle = levels();
  car.update(base, undefined, 1, 0);
  const brake = levels();
  car.update(base, undefined, 0, 1);
  const boost = levels();
  assert.equal(brake.filter((e, i) => e > idle[i] && boost[i] === idle[i]).length, 1);
  assert.equal(boost.filter((e, i) => e > idle[i] && brake[i] === idle[i]).length, 1);
  car.update(base, undefined, 2, -1);
  assert.deepEqual(levels(), brake);
  car.destroy();
});

test("Only the glazing is transparent and the body carries its own clearcoat", () => {
  const renderer = recorder(),
    car = createCar(renderer);
  const glass = renderer.variants.indexOf(305);
  assert.ok(glass >= 0);
  assert.equal(car.batches.filter((b) => b.transparent).length, 1);
  assert.equal(car.batches[glass].transparent, true);
  assert.equal(car.batches[glass].castShadow, false);
  assert.ok((renderer.materials[glass].opacity ?? 1) < 0.5);
  assert.equal(renderer.materials[renderer.variants.indexOf(300)].coat, 1);
  car.destroy();
});

test("Opponents share a reduced mesh set and geometric detail has bounded cost", () => {
  const renderer = recorder();
  const hero = createCar(renderer),
    rival = createCar(renderer, { lod: "rival" });
  assert.ok(hero.triangles >= 150000 && hero.triangles <= 600000);
  assert.ok(rival.triangles < hero.triangles / 6, `rival has ${rival.triangles} triangles`);
  assert.ok(rival.batches.length <= 10);
  const count = renderer.alive();
  const other = createCar(renderer, { lod: "rival" });
  assert.equal(count, renderer.alive());
  hero.destroy();
  assert.ok(renderer.alive() > 0);
  rival.destroy();
  other.destroy();
  assert.equal(renderer.alive(), 0);
});

test("A helmet, steering gloves and mid-mounted engine are visible behind the glazing", () => {
  const renderer = recorder(),
    car = createCar(renderer);
  function count(variant: number, inside: (x: number, y: number, z: number, r: number) => boolean) {
    const data = renderer.meshes[renderer.variants.indexOf(variant)].vertices;
    let n = 0;
    for (let i = 0; i < data.length; i += 12)
      if (inside(data[i], data[i + 1], data[i + 2], data[i + 8])) n++;
    return n;
  }
  assert.ok(
    count(
      302,
      (x, y, z, r) =>
        x > 0.18 && x < 0.49 && y > 0.923 && y < 1.142 && z > -0.24 && z < 0.053 && r > 0.65,
    ) > 100,
  );
  assert.ok(
    count(
      302,
      (x, y, z, r) =>
        x > 0.146 && x < 0.506 && y > 0.788 && y < 0.92 && z > 0.16 && z < 0.3 && r > 0.45,
    ) > 100,
  );
  assert.ok(
    count(303, (x, y, z) => Math.abs(x) < 0.45 && y > 0.8 && y < 1.075 && z > -1.39 && z < -0.671) >
      200,
  );
  car.destroy();
});

test("Side and hood samples retain depth along the shoulder as the bumpers wrap around the car", () => {
  for (const sign of [-1, 1]) {
    for (const h of [0.16, 0.29, 0.49, 0.85, 1]) {
      let x = 0,
        z = 0;
      for (let i = 0; i <= 400; i++) {
        const t = sign * (1.805 + (i * 0.45) / 400);
        const flank = sign * side(t, 0.155 + (profile(t, 4) - 0.155) * h)[2];
        const hood = sign * deck(t, h)[2];
        assert.ok(
          flank - x > 0.001125 * 0.2 && hood - z > 0.001125 * 0.2,
          `compressed body at ${t} and ${h}`,
        );
        x = flank;
        z = hood;
      }
    }
  }
});

test("The grouped field reuses each rival mesh once and keeps live transforms and lights", () => {
  const device = recorder(),
    a = createCar(device, { lod: "rival" }),
    b = createCar(device, { lod: "rival" });
  const field = groupCars([a, b]);
  assert.equal(field.length, a.batches.length);
  assert.ok(field.every((batch) => [2, 8].includes(batch.instances.length)));
  const aPose = transform([5, carRestHeight, 12]),
    bPose = transform([3, carRestHeight, 10]);
  a.update(aPose);
  b.update(bPose, undefined, 1);
  const body = field.find((batch) => batch.instances.length === 2);
  assert.ok(body);
  assert.equal(body.instances[0].model[12], 5);
  assert.equal(body.instances[1].model[12], 3);
  assert.ok(field.some((batch) => batch.instances[0].emissive !== batch.instances[1].emissive));
  a.destroy();
  b.destroy();
  assert.equal(device.alive(), 0);
});

test("Partial allocation failure releases earlier meshes, materials and the failed pair", () => {
  const renderer = recorder();
  const failing = {
    ...renderer,
    createMaterial(options: MaterialOptions) {
      if (renderer.variants.length === 4) throw Error("Mesh budget exhausted");
      return renderer.createMaterial(options);
    },
  };
  assert.throws(() => createCar(failing), /Mesh budget exhausted/);
  assert.equal(renderer.alive(), 0);
});

test("Invalid arguments are caught before allocating GPU objects", () => {
  const renderer = recorder();
  assert.throws(() => createCar(renderer, { paint: [-1, 1, 1] }), RangeError);
  assert.throws(() => createCar(renderer, { paint: [NaN, 0, 0] }), RangeError);
  assert.equal(renderer.alive(), 0);
});

test("Generated vertex frames and triangle addresses are valid for both detail levels", () => {
  const renderer = recorder();
  const hero = createCar(renderer);
  const rival = createCar(renderer, { lod: "rival" });
  for (const { vertices, indices } of renderer.meshes) {
    assert.ok(vertices.length % 12 === 0 && indices.length % 3 === 0);
    assert.ok(vertices.every(Number.isFinite));
    assert.ok(indices.every((i) => i < vertices.length / 12));
    for (let i = 3; i < vertices.length; i += 12) {
      const norm = Math.hypot(vertices[i], vertices[i + 1], vertices[i + 2]);
      assert.ok(Math.abs(norm - 1) < 0.00001);
    }
  }
  hero.destroy();
  rival.destroy();
});
