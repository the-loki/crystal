import assert from "node:assert/strict";
import { test } from "node:test";
import { multiply, transform, transformPoint } from "@crystal/geometry";
import type { MaterialOptions, Mesh, MeshData } from "@crystal/renderer";
import { type Craft, createCraft } from "../index.ts";

const rest = { time: 0, throttle: 0, boost: 0, hover: 0, bank: 0, pitch: 0, gear: 0, scan: 0 };

function recorder(failAt = Infinity) {
  const meshes = new Map<Mesh, MeshData>();
  const variants: number[] = [];
  const materials: MaterialOptions[] = [];
  let live = 0;
  function handle() {
    const ticket = ++live;
    if (ticket === failAt) {
      live--;
      throw Error("Upload failure");
    }
    return {
      destroy() {
        live--;
      },
    };
  }
  return {
    meshes,
    variants,
    materials,
    live: () => live,
    createMesh(data: MeshData) {
      const mesh = handle();
      meshes.set(mesh, data);
      return mesh;
    },
    createMaterial(options: MaterialOptions = {}) {
      const mat = handle();
      variants.push(options.variant ?? 0);
      materials.push(options);
      return { ...mat, masked: false, maskRevision: 0, invalidateMask() {} };
    },
  };
}

function bounds(craft: Craft, meshes: Map<Mesh, MeshData>) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  for (const { mesh, instances } of craft.batches) {
    const data = meshes.get(mesh);
    assert.ok(data);
    triangles += (data.indices.length * instances.length) / 3;
    const v = data.vertices;
    for (const { model } of instances)
      for (let i = 0; i < v.length; i += 12) {
        const point = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        for (let j = 0; j < 3; j++) {
          min[j] = Math.min(min[j], point[j]);
          max[j] = Math.max(max[j], point[j]);
        }
      }
  }
  return { min, max, triangles };
}

test("the survey craft is a symmetric twelve metre twin duct with a nine metre hull", () => {
  const port = recorder(),
    craft = createCraft(port);
  craft.update(transform(), rest);
  const { min, max, triangles } = bounds(craft, port.meshes);
  assert.ok(max[0] > 5.87 && max[0] < 6.13 && Math.abs(max[0] + min[0]) < 0.002);
  assert.ok(max[2] > 4.65 && max[2] < 4.92 && min[2] < -4.66 && min[2] > -4.98);
  assert.ok(max[1] > 1.23 && min[1] < -0.6);
  assert.ok(triangles > 16000 && triangles < 395000);
  assert.ok(craft.batches.length <= 42 && port.variants.every((id) => id >= 1200 && id < 1250));
  for (const data of port.meshes.values()) {
    const v = data.vertices;
    assert.ok(v.every(Number.isFinite) && v.length % 12 === 0);
    assert.ok(data.indices.every((i) => i < v.length / 12));
    for (let i = 0; i < v.length; i += 12)
      assert.ok(Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1) < 0.002);
  }
  craft.destroy();
  craft.destroy();
  assert.equal(port.live(), 0);
});

test("an interrupted craft upload retires earlier meshes and materials", () => {
  const port = recorder(4);
  assert.throws(() => createCraft(port), /Upload failure/);
  assert.equal(port.live(), 0);
});

test("the swept wing clears its turbine even at the incoming nacelle", async () => {
  const { turbine, wingPoint } = await import("../wing.ts");
  const { cowling } = await import("../power.ts");
  const clearance = (x: number, z: number) => Math.hypot(x - turbine[0], z - turbine[2]);
  let minimum = Infinity;
  for (let i = 0; i <= 200; i++) {
    const [x, , z] = cowling(Math.PI / 2, i / 200);
    minimum = Math.min(minimum, clearance(x, z));
    const [tip, , chord] = wingPoint(i / 200, 1, true);
    assert.ok(clearance(tip, chord) > 1.126);
  }
  assert.ok(minimum > 1.106, "Turbine lip intersects the engine housing");
});

test("the aft deck carries raised heat vanes and a paired emergency light", () => {
  const port = recorder(),
    craft = createCraft(port);
  let rails = 0,
    plates = 0;
  for (const batch of craft.batches) {
    const v = port.meshes.get(batch.mesh)?.vertices;
    assert.ok(v);
    for (let i = 0; i < v.length; i += 12) {
      if (v[i + 2] < -4.01 && v[i] > 0.1 && v[i] < 0.71 && (batch.instances[0].emissive ?? 0) > 1)
        rails++;
      if (
        v[i] > 0.31 &&
        v[i] < 0.81 &&
        v[i + 2] < -1.47 &&
        v[i + 2] > -3.52 &&
        v[i + 1] > 0.59 &&
        (batch.instances[0].metallic ?? 0) > 0.65
      )
        plates++;
    }
  }
  assert.ok(rails > 40 && plates > 140);
  craft.destroy();
});

test("the exhaust pair vectors downward on hover and trims independently in a bank", () => {
  const port = recorder(),
    craft = createCraft(port);
  const pair = craft.batches
    .flatMap((b) => b.instances)
    .filter((p) => String(p.motionId).includes("/nozzle/core/"));
  assert.equal(pair.length, 2);
  craft.update(transform(), rest);
  const [a, b] = pair;
  const idle = a.emissive ?? 0;
  const links = pair.map((p) => p.model);
  assert.ok(a.model[10] > 0.999 && a.model[12] === -b.model[12]);
  craft.update(transform([1, 2, 3]), {
    ...rest,
    hover: 1,
    bank: 0.52,
    throttle: 0.77,
    boost: 0.91,
  });
  assert.ok(a.model[9] > 0.91 && b.model[9] > 0.91 && Math.abs(a.model[10] - b.model[10]) > 0.05);
  assert.ok((a.emissive ?? 0) > idle + 5);
  assert.equal(a.model, links[0]);
  assert.equal(b.model, links[1]);
  craft.destroy();
});

test("both tips fold on their hinge and trim against roll", () => {
  const port = recorder(),
    craft = createCraft(port);
  const tips = craft.batches
    .flatMap((b) => b.instances)
    .filter((p) => String(p.motionId).includes("/tip/wing/"));
  assert.equal(tips.length, 2);
  const pin = [4.84, 0.18, -1] as const;
  craft.update(transform(), rest);
  const anchor = transformPoint(tips[0].model, pin);
  craft.update(transform(), { ...rest, hover: 1, bank: 0.62 });
  const moved = transformPoint(tips[0].model, pin);
  assert.ok(Math.hypot(...moved.map((v, i) => v - anchor[i])) < 0.009);
  const [a, b] = tips.map((p) => transformPoint(p.model, [5.945, 0.743, -2.749]));
  assert.ok(a[1] > 1.11 && b[1] > 1.11 && Math.abs(a[1] - b[1]) > 0.08);
  craft.destroy();
});

test("the lift rotors stay centered on their fixed stators and spin without a phase jump when hover engages", async () => {
  const port = recorder(),
    craft = createCraft(port);
  const [rotor] = craft.batches
    .flatMap((b) => b.instances)
    .filter((p) => String(p.motionId).includes("/fan/alloy/"));
  const { turbine } = await import("../wing.ts");
  craft.update(transform(), { ...rest, time: 95 });
  const pose = rotor.model.slice();
  craft.update(transform(), { ...rest, time: 95.001, hover: 0.008 });
  assert.ok(Math.hypot(pose[0] - rotor.model[0], pose[2] - rotor.model[2]) < 0.05);
  craft.update(transform(), { ...rest, time: 95.368, hover: 0.7 });
  assert.ok(Math.hypot(pose[0] - rotor.model[0], pose[2] - rotor.model[2]) > 0.09);
  for (let j = 0; j < 3; j++) assert.ok(Math.abs(rotor.model[12 + j] - turbine[j]) < 0.0001);
  const sides = craft.batches.filter((b) => String(b.instances[0].motionId).includes("/side/"));
  let brackets = 0;
  for (const batch of sides) {
    const v = port.meshes.get(batch.mesh)?.vertices;
    assert.ok(v);
    for (let i = 0; i < v.length; i += 12) {
      const r = Math.hypot(v[i] - turbine[0], v[i + 2] - turbine[2]);
      if (r < 0.87 && r > 0.33 && v[i + 1] < 0.055) brackets++;
    }
  }
  assert.ok(brackets > 80, "the lift motor needs fixed struts beneath the rotating compressor");
  craft.destroy();
});

test("the glazed observatory transmits light over real optical collectors", () => {
  const port = recorder(),
    craft = createCraft(port);
  const visor = craft.batches.find((b) => b.transparent);
  assert.ok(visor && !visor.castShadow);
  assert.ok(port.materials.some((m) => (m.opacity ?? 1) < 0.64));
  const eyes = craft.batches.find((b) => String(b.instances[0].motionId).includes("/body/optic/"));
  assert.ok(eyes);
  const lens = port.meshes.get(eyes.mesh)?.vertices;
  assert.ok(lens);
  let tops = 0;
  for (let i = 0; i < lens.length; i += 12)
    if (lens[i + 2] > 2.07 && lens[i + 2] < 4.32 && lens[i + 1] > 0.49) tops++;
  assert.ok(tops > 350);
  craft.destroy();
});

test("the ventral scanner travels with its carrier, changes bearing and powers up its light", () => {
  const port = recorder(),
    craft = createCraft(port);
  const part = (id: string) =>
    craft.batches.flatMap((b) => b.instances).find((p) => String(p.motionId).includes(id));
  const eye = part("/scanner/optic/"),
    carrier = part("/yoke/graphite/"),
    light = part("/scanner/light/");
  assert.ok(eye && carrier && light);
  craft.update(transform(), rest);
  const height = eye.model[13],
    power = light.emissive ?? 0;
  craft.update(transform(), { ...rest, time: 3.48, scan: 1 });
  assert.ok(eye.model[13] < height - 0.35);
  assert.equal(eye.model[13], carrier.model[13]);
  assert.ok(Math.abs(eye.model[8]) > 0.084 && eye.model[9] < -0.25);
  assert.ok((light.emissive ?? 0) > power + 1.5);
  craft.destroy();
});

test("the skid links maintain contact on one plane below the fully vectored engines", async () => {
  const { gearClearance } = await import("../index.ts");
  const port = recorder(),
    craft = createCraft(port);
  craft.update(transform(), rest);
  assert.ok(bounds(craft, port.meshes).min[1] > -0.95);
  craft.update(transform(), { ...rest, gear: 1, hover: 1, scan: 1 });
  const { min } = bounds(craft, port.meshes);
  assert.ok(
    gearClearance > 1.79 && gearClearance < 1.91 && Math.abs(min[1] + gearClearance) < 0.002,
  );
  const feet = craft.batches.find((b) =>
    String(b.instances[0].motionId).includes("/skid/"),
  )?.instances;
  const links = craft.batches.find((b) =>
    String(b.instances[0].motionId).includes("/arm/"),
  )?.instances;
  assert.ok(feet && links && feet.length === 2 && links.length === 4);
  for (const gear of [0, 0.18, 0.58, 0.82, 1]) {
    craft.update(transform(), { ...rest, gear });
    const [a, b] = feet.map((p) => p.model);
    assert.ok(a[12] === -b[12] && a[13] === b[13] && a[5] === 1);
    for (const p of links) {
      const delta = [a[13] - p.model[13], a[14]];
      assert.ok(Math.abs(Math.hypot(...delta) - 1.393) < 0.001);
    }
  }
  craft.destroy();
});

test("stationary wing skins keep signed coordinates for asymmetric stencils", () => {
  const port = recorder(),
    craft = createCraft(port);
  for (const kind of ["wing", "fin"]) {
    const plate = craft.batches.find((b) =>
      String(b.instances[0].motionId).includes(`/body/${kind}/`),
    );
    assert.ok(plate && plate.instances.length === 1);
    const data = port.meshes.get(plate.mesh)?.vertices;
    assert.ok(data);
    let left = 0,
      right = 0;
    for (let i = 0; i < data.length; i += 12) {
      if (data[i + 6] > 0.1 && data[i] > 0) left++;
      if (data[i + 6] < -0.1 && data[i] < 0) right++;
    }
    assert.ok(left > 500 && left === right);
  }
  craft.destroy();
});

test("swing bearings stay anchored on both sides of the exhaust ball", async () => {
  const { gimbal } = await import("../power.ts");
  const port = recorder(),
    craft = createCraft(port);
  const support = craft.batches.find((b) =>
    String(b.instances[0].motionId).includes("/side/alloy/"),
  );
  assert.ok(support);
  const v = port.meshes.get(support.mesh)?.vertices;
  assert.ok(v);
  let outer = 0,
    inner = 0;
  for (let i = 0; i < v.length; i += 12) {
    if (Math.hypot(v[i + 1] - gimbal[1], v[i + 2] - gimbal[2]) > 0.19) continue;
    if (v[i] > gimbal[0] + 0.636) outer++;
    if (v[i] < gimbal[0] - 0.636) inner++;
  }
  assert.ok(outer > 90 && inner > 90);
  craft.destroy();
});

test("left and right navigation lights remain distinct, the anti-collision beacons pulse together", () => {
  const port = recorder(),
    craft = createCraft(port);
  const ids = craft.batches.flatMap((b) => b.instances);
  const [red, green] = ids.filter((p) => String(p.motionId).includes("/tip/light/"));
  const beacons = ids.filter((p) => String(p.motionId).includes("/side/beacon/"));
  assert.equal(beacons.length, 2);
  craft.update(transform(), rest);
  assert.ok(red.tint && red.tint[0] > red.tint[1] * 8);
  assert.ok(green.tint && green.tint[1] > green.tint[0] * 8);
  const light = [];
  for (let i = 0; i <= 60; i++) {
    craft.update(transform(), { ...rest, time: i / 30 });
    light.push(beacons[0].emissive ?? 0);
    assert.equal(beacons[0].emissive, beacons[1].emissive);
  }
  assert.ok(Math.max(...light) > Math.min(...light) + 3);
  craft.destroy();
});

test("boost spills a bounded amount of light onto the exhaust lips", () => {
  const port = recorder(),
    craft = createCraft(port);
  const plates = craft.batches
    .flatMap((b) => b.instances)
    .filter((p) => String(p.motionId).includes("/nozzle/petal/"));
  assert.equal(plates.length, 2);
  craft.update(transform(), rest);
  const idle = plates[0].emissive ?? 0;
  craft.update(transform(), { ...rest, throttle: 1, boost: 1 });
  const glow = plates[0].emissive ?? 0;
  assert.ok(glow > idle + 0.17 && glow < 1);
  craft.destroy();
});

test("the initial pose is renderable, bad inputs leave it intact, and updates stop after disposal", () => {
  const port = recorder(),
    craft = createCraft(port);
  const all = craft.batches.flatMap((b) => b.instances);
  const before = all.map((p) => p.model.slice());
  assert.ok(before.some((p) => p[12] > 3));
  assert.equal(new Set(all.map((p) => p.motionId)).size, all.length);
  assert.throws(
    () => craft.update(transform([2, 4, 6]), { ...rest, bank: Number.NaN }),
    RangeError,
  );
  assert.deepEqual(
    all.map((p) => p.model),
    before,
  );
  assert.throws(() => craft.update(new Float32Array(12), rest), RangeError);
  craft.destroy();
  assert.throws(() => craft.update(transform(), rest), /released/);
});

test("the same in-place joints follow every component of a moving world pose", () => {
  const port = recorder(),
    craft = createCraft(port);
  const controls = {
    time: 13.41,
    throttle: 0.7,
    boost: 0.19,
    hover: 0.44,
    bank: -0.685,
    pitch: 0.268,
    gear: 0.54,
    scan: 0.74,
  };
  craft.update(transform(), controls);
  const all = craft.batches.flatMap((b) => b.instances);
  const initial = all.map((p) => p.model.slice());
  const matrices = all.map((p) => p.model);
  const world = transform([235.7, -8.87, -1844.952], [0.1, 0.39, -0.27]);
  craft.update(world, controls);
  all.forEach((p, i) => {
    assert.equal(p.model, matrices[i]);
    const expected = multiply(world, initial[i]);
    for (let j = 0; j < 16; j++) assert.ok(Math.abs(p.model[j] - expected[j]) < 0.00024);
  });
  craft.destroy();
});
