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

test("Mirrored splitter and diffuser trim meet without internal tube caps along the center plane", () => {
  for (const lod of ["hero", "rival"] as const) {
    const device = recorder();
    const car = createCar(device, { lod });
    try {
      let caps = 0;
      for (const { vertices: v, indices } of device.meshes) {
        for (let i = 0; i < indices.length; i += 3) {
          const a = indices[i] * 12,
            b = indices[i + 1] * 12,
            c = indices[i + 2] * 12;
          if (
            v[a + 1] < 0.2 &&
            Math.abs(v[a + 2]) > 2.25 &&
            Math.max(Math.abs(v[a]), Math.abs(v[b]), Math.abs(v[c])) < 0.000002
          )
            caps++;
        }
      }
      assert.equal(caps, 0, lod);
    } finally {
      car.destroy();
    }
  }
});

// Barycentric ray intersections on a coordinate plane.
function hits({ vertices: v, indices }: MeshData, axis: number, y: number, z: number) {
  const row = (axis + 1) % 3,
    col = (axis + 2) % 3;
  const depths: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 12,
      b = indices[i + 1] * 12,
      c = indices[i + 2] * 12;
    const ay = v[a + row] - v[c + row],
      az = v[a + col] - v[c + col];
    const by = v[b + row] - v[c + row],
      bz = v[b + col] - v[c + col];
    const py = y - v[c + row],
      pz = z - v[c + col],
      area = ay * bz - az * by;
    if (!area) continue;
    const u = (py * bz - pz * by) / area,
      t = (ay * pz - az * py) / area,
      w = 1 - u - t;
    if (u > 0 && t > 0 && w > 0) depths.push(u * v[a + axis] + t * v[b + axis] + w * v[c + axis]);
  }
  return depths;
}

function crossings(mesh: MeshData, r: number, angle: number, minimum: number) {
  return hits(mesh, 0, r * Math.cos(angle), r * Math.sin(angle)).filter((x) => x > minimum).length;
}

test("The splitter stripe stands clear of the carbon panel along its span", () => {
  const device = recorder(),
    car = createCar(device);
  const carbon = device.meshes[device.variants.indexOf(301)];
  const gold = device.meshes[device.variants.indexOf(304)];
  try {
    for (const x of [-0.61, -0.38, 0.02, 0.43, 0.61]) {
      const y = 0.136 + 0.027 * (x / 0.906) ** 4;
      const front = Math.max(...hits(carbon, 2, x, y));
      const stripe = Math.max(...hits(gold, 2, x, y));
      assert.ok(
        front > 2.2 && stripe - front > 0.001,
        `Insufficient clearance at ${x}: ${stripe - front}`,
      );
    }
  } finally {
    car.destroy();
  }
});

test("The spoke trunk, fork and polished bevel each present a single surface to the viewer", () => {
  for (const lod of ["hero", "rival"] as const) {
    const device = recorder(),
      car = createCar(device, { lod });
    const rim = device.meshes[device.variants.indexOf(310)];
    try {
      for (const [radius, angle] of [
        [0.095, -0.031],
        [0.14, -0.058],
        [0.16, 0.14],
        [0.21, 0.168],
      ]) {
        assert.equal(crossings(rim, radius, angle, 0.095), 1, `${lod} radius ${radius}`);
      }
      assert.equal(crossings(rim, 0.21, 0, 0.095), 0);
      assert.equal(crossings(rim, 0.068, 0.36, 0.118), 1, "The hub hides the leading bevel");
      assert.equal(crossings(rim, 0.0505, 0.61, 0.118), 0, "Neighboring spokes clip at the hub");
      assert.equal(crossings(rim, 0.239, 0.172, 0.125), 0, "Spoke punctures the outer rim");
    } finally {
      car.destroy();
    }
  }
});

test("Brake wear bands are part of the rotor surface", () => {
  const device = recorder(),
    car = createCar(device);
  const rotor = device.meshes[device.variants.indexOf(311)];
  try {
    for (const radius of [0.118, 0.132, 0.154, 0.182, 0.189]) {
      assert.equal(crossings(rotor, radius - 0.0001, 0.39, 0.068), 1);
    }
  } finally {
    car.destroy();
  }
});

test("Livery coordinates follow both sides of the curved shell without another decal mesh", () => {
  for (const lod of ["hero", "rival"] as const) {
    const device = recorder(),
      car = createCar(device, { lod });
    try {
      const data = device.meshes[device.variants.indexOf(300)].vertices;
      const sides = [0, 0],
        top = [0, 0];
      for (let i = 0; i < data.length; i += 12) {
        const x = data[i],
          y = data[i + 1],
          z = data[i + 2];
        const u = data[i + 6],
          v = data[i + 7];
        if (v < 3) continue;
        const panel = v > 6 ? top : sides;
        assert.ok(Math.abs(u - (lod === "hero" ? 5 : 12) - z) < 0.00001);
        assert.ok(Math.abs(v - (v > 6 ? 8 + Math.abs(x) : 4 + y)) < 0.00001);
        if (Math.abs(x) > 0.001) panel[Number(x > 0)]++;
      }
      assert.ok(sides.every((n) => n > 300) && top.every((n) => n > 500));
      assert.equal(car.batches.length, lod === "hero" ? 13 : 10);
    } finally {
      car.destroy();
    }
  }
});

test("Two separate rows of brake diodes light both rear vents while a single tow eye stays clear of the exhaust", () => {
  const device = recorder(),
    car = createCar(device);
  try {
    const lights = device.meshes[device.variants.indexOf(306)].vertices;
    const bars = new Set<string>();
    for (let i = 0; i < lights.length; i += 12) {
      const x = lights[i],
        y = lights[i + 1],
        z = lights[i + 2];
      if (Math.abs(x) < 0.49 || Math.abs(x) > 0.745 || y < 0.647 || y > 0.684 || z > -2.172)
        continue;
      if (lights[i + 8] > 0.42) continue;
      bars.add([Math.sign(x), Math.floor(y * 75)].join("/"));
    }
    assert.ok(bars.size >= 4, "The brake matrix is missing");
    const trim = device.meshes[device.variants.indexOf(302)].vertices;
    let eye = 0;
    for (let i = 0; i < trim.length; i += 12) {
      if (
        trim[i + 2] > -2.335 ||
        trim[i + 1] > 0.527 ||
        trim[i + 1] < 0.341 ||
        trim[i + 8] < 0.7 ||
        trim[i + 9] > 0.1
      )
        continue;
      assert.ok(trim[i] > 0.31 && trim[i] < 0.531, "Tow eye crosses a tailpipe or is mirrored");
      eye++;
    }
    assert.ok(eye > 50);
  } finally {
    car.destroy();
  }
});

test("Polished rim, gold keyline and diagonal tread never compete with an underlying face", () => {
  for (const lod of ["hero", "rival"] as const) {
    const device = recorder(),
      car = createCar(device, { lod });
    try {
      const rim = device.meshes[device.variants.indexOf(310)];
      for (const a of [0.197, 0.539, 1.01, 2.441]) {
        for (const radius of [0.232, 0.242, 0.243, 0.244, 0.245]) {
          assert.equal(crossings(rim, radius, a, 0.112), 1, `${lod} rim r=${radius} angle=${a}`);
        }
      }
      const tire = device.meshes[device.variants.indexOf(309)];
      for (const x of [-0.076, 0.047, 0.058, 0.074]) {
        for (let i = 0; i < 120; i++) {
          const z = (0.152 * (i + 0.5)) / 120;
          assert.equal(
            hits(tire, 1, z, x).filter((y) => y > 0.283).length,
            1,
            `${lod} tread x=${x} z=${z}`,
          );
        }
      }
    } finally {
      car.destroy();
    }
  }
});

test("Both rolling assemblies use a proper rotation so tire lettering stays legible, without moving the calipers forward", () => {
  const device = recorder(),
    car = createCar(device);
  try {
    for (const [index, batch] of car.batches.entries()) {
      if (batch.instances.length !== 4) continue;
      for (const { model: m } of batch.instances) {
        if (device.variants[index] === 312) {
          assert.equal(m[10], 1);
          continue;
        }
        assert.ok(m[0] * m[5] * m[10] > 0.999, "Mirrored wheel reverses its tread lettering");
        assert.equal(m[0], Math.sign(m[12]));
      }
    }
  } finally {
    car.destroy();
  }
});

test("The carbon roof replaces the central metal skin and an air dam seals the gap above the splitter", () => {
  for (const lod of ["hero", "rival"] as const) {
    const device = recorder(),
      car = createCar(device, { lod });
    try {
      const carbon = device.meshes[device.variants.indexOf(301)],
        paint = device.meshes[device.variants.indexOf(300)];
      // Above the helmet crown, which shares carbon on the simplified model.
      for (const x of [-0.293, -0.122, 0.148, 0.337]) {
        assert.equal(hits(carbon, 1, -0.15, x).filter((y) => y > 1.14).length, 1);
        assert.equal(
          hits(paint, 1, -0.15, x).filter((y) => y > 1.14).length,
          0,
          "Underlying paint surface overlaps the carbon roof",
        );
      }
      for (const x of [0.036, 0.291, 0.489, 0.608]) {
        assert.ok(
          hits(carbon, 2, x, 0.148).some((z) => z > 2.1 && z < 2.259),
          "Open gap beneath grille",
        );
      }
    } finally {
      car.destroy();
    }
  }
});

test("Rivals retain a helmet and a swept rear foil visible over the tail at racing distance", () => {
  const device = recorder(),
    car = createCar(device, { lod: "rival" });
  try {
    const carbon = device.meshes[device.variants.indexOf(301)].vertices;
    let helmet = 0;
    for (let i = 0; i < carbon.length; i += 12) {
      const [x, y, z] = carbon.subarray(i, i + 3);
      if (x > 0.2 && x < 0.45 && y > 1.055 && z > -0.241 && z < 0.08 && carbon[i + 8] > 0.7)
        helmet++;
    }
    assert.ok(helmet > 10, "Empty cockpit");
    const shell = device.meshes[device.variants.indexOf(300)].vertices;
    let tips = 0;
    for (let i = 0; i < shell.length; i += 12) {
      if (Math.abs(shell[i]) > 0.713 && shell[i + 1] > 1.081 && shell[i + 2] < -1.876) tips++;
    }
    assert.ok(tips > 4, "Painted winglets missing");
    assert.ok(car.triangles < 60000);
    assert.equal(car.batches.length, 10);
  } finally {
    car.destroy();
  }
});

test("The vermilion stripe follows straight raked stations all the way along the foil", () => {
  const device = recorder(),
    car = createCar(device);
  try {
    const carbon = device.meshes[device.variants.indexOf(301)].vertices;
    const left = new Map<number, number>();
    for (let i = 0; i < carbon.length; i += 12) {
      if (
        carbon[i] < 0.55 ||
        carbon[i + 1] < 0.989 ||
        carbon[i + 2] > -1.85 ||
        carbon[i + 8] < 0.8 ||
        carbon[i + 9] > 0.283
      )
        continue;
      const v = carbon[i + 7];
      const x = carbon[i] / (0.878 + 0.028 * v);
      left.set(v, Math.min(left.get(v) ?? 1, x));
    }
    assert.ok(left.size > 10);
    const origin = left.get(0),
      end = left.get(1);
    assert.ok(origin && end && origin - end > 0.027);
    for (const [t, x] of left)
      assert.ok(Math.abs(origin + t * (end - origin) - x) < 0.0005, "Jagged stripe edge");
  } finally {
    car.destroy();
  }
});
