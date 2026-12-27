import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Batch, Material, Mesh, MeshData, Renderer } from "@crystal/renderer";
import { assertDistinctFaces } from "../../test/faces.ts";
import { createSolar, solarSite } from "../index.ts";

const approach: Vec3 = [1200, 470, -6910];
function lab(limit = Infinity) {
  const data = new Map<Mesh, MeshData>(),
    types = new Map<Material, number>();
  const renderer: Pick<Renderer, "createMesh" | "createMaterial"> = {
    createMesh(values) {
      if (data.size === limit) throw Error("mesh budget");
      assert.ok(values.vertices.every(Number.isFinite));
      const mesh = {
        destroy() {
          data.delete(mesh);
        },
      };
      data.set(mesh, values);
      return mesh;
    },
    createMaterial({ variant = 0 } = {}) {
      assert.ok(variant >= 1400 && variant < 1500);
      const material = {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          types.delete(material);
        },
      };
      types.set(material, variant);
      return material;
    },
  };
  function inspect(row: Batch, point: (p: Vec3) => void) {
    const part = data.get(row.mesh);
    assert.ok(part);
    const v = part.vertices;
    for (const { model } of row.instances)
      for (let i = 0; i < v.length; i += 12)
        point(transformPoint(model, [v[i], v[i + 1], v[i + 2]]));
  }
  return { renderer, data, types, inspect };
}

test("A low pass through the coronagraph clears its open aperture and exposed control deck", () => {
  const { renderer, inspect } = lab();
  const station = createSolar(renderer, () => 180);
  assert.deepEqual(solarSite, [1200, 252, -8360]);
  for (const phase of [0, 0.45, 1]) {
    let highest = -Infinity,
      pad = -Infinity;
    for (const batch of station.update(approach, 30, phase, phase))
      inspect(batch, ([x, y, z]) => {
        highest = Math.max(highest, y);
        if (Math.hypot(x - solarSite[0], z - solarSite[2]) < 42) pad = Math.max(pad, y);
        if (Math.abs(z + 8750) < 250) assert.ok(Math.hypot(x - 1200, y - 548) > 57);
      });
    assert.ok(highest > 670 && highest < 800);
    assert.equal(pad, solarSite[1]);
  }
  station.destroy();
});

test("Tracking aligns the aperture with the sun and can be rewound with no transform drift", () => {
  const { renderer } = lab();
  const station = createSolar(renderer, () => 180);
  const sample = (a: number) => station.update(approach, 10, a, 0);
  const crown = sample(0).find((row) =>
    row.instances.some(
      ({ model }) => model[12] === 1200 && model[13] === 548 && model[14] === -8750,
    ),
  );
  assert.ok(crown);
  const model = crown.instances[0].model,
    parked = model.slice();
  sample(1);
  const sun = [0.12, 0.24, -1],
    length = Math.hypot(...sun);
  for (const [i, v] of sun.entries()) assert.ok(Math.abs(model[i + 8] + v / length) < 1e-5);
  assert.notDeepEqual(model, parked);
  const revision = crown.revision;
  sample(1);
  assert.equal(crown.revision, revision);
  sample(0);
  assert.deepEqual(model, parked);
  station.destroy();
});

test("Destroying the station or aborting its assembly releases every owned mesh and material", () => {
  for (const limit of [2, Infinity]) {
    const { renderer, data, types } = lab(limit);
    if (limit === Infinity) {
      const station = createSolar(renderer, () => 180);
      const rows = station.update(approach, 20, 1, 0);
      const field = rows.find((row) => row.instances.length > 5000);
      assert.ok(field);
      station.destroy();
      station.destroy();
      assert.equal(rows.length + field.instances.length, 0);
      assert.throws(() => station.update(approach, 0, 0, 0), /destroyed/);
    } else assert.throws(() => createSolar(renderer, () => 180), /mesh budget/);
    assert.equal(data.size + types.size, 0);
  }
});

test("An elevated transfer gallery spans the forks above a clear northbound service lane", () => {
  const { renderer, inspect } = lab();
  const station = createSolar(renderer, () => 180);
  const stations = new Set<number>();
  let east = 0,
    west = 0;
  for (const row of station.update(approach, 0, 1, 0)) {
    inspect(row, ([x, y, z]) => {
      if (Math.abs(z + 8750) > 240) return;
      const u = x - 1200;
      if (Math.abs(u) < 126 && y > 275 && y < 339) stations.add(Math.floor(u / 24));
      if (Math.abs(u) < 24) assert.ok(y > 267 || y < 191);
      if (u > 196) east = Math.max(east, y);
      if (u < -196) west = Math.max(west, y);
    });
  }
  assert.ok(stations.size >= 10);
  assert.ok(Math.max(east, west) > 644 && Math.abs(east - west) > 43);
  station.destroy();
});

test("The shutter leaves withdraw from the optical path and deploy in sequence at totality", () => {
  const { renderer } = lab(),
    station = createSolar(renderer, () => 180);
  const leaves = station
    .update(approach, 42, 1, 0)
    .find(
      (row) => row.instances.length === 18 && row.instances.every(({ model }) => model[13] > 393),
    );
  assert.ok(leaves);
  const radii = () =>
    leaves.instances.map(({ model: m }) => Math.hypot(m[12] - 1200, m[13] - 548, m[14] + 8750));
  const open = radii();
  station.update(approach, 42, 1, 0.8);
  const mid = radii();
  station.update(approach, 42, 1, 1);
  const closed = radii();
  assert.ok(Math.max(...mid) - Math.min(...mid) > 7);
  assert.ok(closed.every((r, i) => r + 15 < open[i] && r > 84));
  station.update(approach, 42, 1, 0);
  assert.deepEqual(radii(), open);
  station.destroy();
});

test("Thousands of two-axis mirrors progressively focus reflected sunlight on the elevated receiver", () => {
  const { renderer, types } = lab();
  const station = createSolar(renderer, () => 180);
  const group = station
    .update(approach, 20, 0, 0)
    .find((row) => row.pbr && types.get(row.pbr) === 1401);
  assert.ok(group);
  const panels = group.instances;
  const stowed = panels.slice(0, 31).map((p) => p.model.slice());
  assert.ok(panels.length > 3900 && panels.length < 6200);
  assert.ok(panels.every(({ model }) => model[5] > 0.98));
  station.update(approach, 20, 0.48, 0);
  assert.ok(panels.some(({ model }) => model[5] < 0.56));
  assert.ok(panels.some(({ model }) => model[5] > 0.98));
  station.update(approach, 20, 1, 0);
  const sun = [0.12, 0.24, -1],
    length = Math.hypot(...sun);
  for (const { model: m } of panels) {
    const to = [684 - m[12], 505 - m[13], -9100 - m[14]];
    const d = Math.hypot(...to);
    const dot = sun[0] * m[4] + sun[1] * m[5] + sun[2] * m[6];
    for (let i = 0; i < 3; i++)
      assert.ok(Math.abs((2 * dot * m[4 + i] - sun[i]) / length - to[i] / d) < 0.00001);
    const r = Math.hypot(m[12] - 1200, m[14] + 8750);
    assert.ok(r > 800 && r < 2700);
  }
  const previous = group.revision;
  station.update(approach, 22, 1, 0.8);
  assert.equal(group.revision, previous);
  station.update(approach, 20, 0, 0);
  for (const [i, model] of stowed.entries()) assert.deepEqual(panels[i].model, model);
  station.destroy();
});

test("Field service details follow a low pass without moving the mirror pivots", () => {
  const { renderer, types } = lab();
  const station = createSolar(renderer, () => 180);
  const home: Vec3 = [1200, 730, -8750];
  const rows = station.update(home, 0, 1, 0);
  const mirrors = rows.find((row) => row.pbr && types.get(row.pbr) === 1401);
  assert.ok(mirrors);
  const count = () => rows.reduce((n, row) => n + row.instances.length, 0);
  const distant = count();
  const pivot = mirrors.instances[0].model;
  const low: Vec3 = [pivot[12], pivot[13] + 9, pivot[14]];
  station.update(low, 1, 1, 0);
  assert.ok(count() > distant && count() < distant + 600);
  const revisions = rows.map((row) => row.revision);
  station.update(low, 1, 1, 0);
  assert.deepEqual(
    rows.map((row) => row.revision),
    revisions,
  );
  station.update(home, 2, 1, 0);
  assert.equal(count(), distant);
  station.destroy();
});

test("The paved runway ends inside the flat basin and leaves each mirror pier on solid ground", () => {
  const { renderer, inspect, types, data } = lab();
  const station = createSolar(renderer, () => 180);
  const rows = station.update(approach, 0, 1, 0);
  const rings = new Set<number>();
  let shoulders = 0;
  for (const row of rows) {
    if (!row.pbr || types.get(row.pbr) !== 1402) continue;
    assert.equal(row.castShadow, false);
    const mesh = data.get(row.mesh);
    assert.ok(mesh);
    for (let i = 4; i < mesh.vertices.length; i += 12) assert.ok(mesh.vertices[i] > 0.85);
    inspect(row, ([x, y, z]) => {
      const r = Math.hypot(x - 1200, z + 8750);
      assert.ok(y >= 179 && y < 181.5 && r < 2830);
      if (y > 180.2) assert.ok(Math.hypot(x - 684, z + 9100) > 58);
      if (y > 180.1 && r > 700) rings.add(Math.round(r));
      if (y > 180.1 && z > -6900 && Math.abs(x - 1200) < 36) shoulders++;
    });
  }
  assert.ok(shoulders >= 8);
  assert.ok([775, 1354, 2048, 2736].every((r) => rings.has(r - 12) && rings.has(r + 12)));
  station.destroy();
});

test("The receiver uncovers its absorber while the array locks on, then dims when the sun disappears", () => {
  const { renderer, types } = lab();
  const station = createSolar(renderer, () => 180);
  const rows = station.update(approach, 0, 0, 0);
  const absorber = rows.find((row) => row.pbr && types.get(row.pbr) === 1403);
  assert.ok(absorber);
  const heat = absorber.instances[0];
  const sleeves = rows.filter(
    (row) =>
      row !== absorber &&
      row.instances.some(({ model: m }) => m[12] === 684 && m[13] === 505 && m[14] === -9100),
  );
  assert.equal(heat.emissive, 0);
  station.update(approach, 5, 0.35, 0);
  const shutter = sleeves.map((r) => r.instances[0].model).find((m) => m[13] > 505);
  assert.ok(shutter);
  assert.ok(shutter[13] > 520 && shutter[13] < 534);
  station.update(approach, 5, 1, 0);
  assert.ok(shutter[13] >= 553 && Number(heat.emissive) > 8);
  station.update(approach, 5, 1, 1);
  assert.ok(Number(heat.emissive) < 3);
  assert.deepEqual([...heat.model.subarray(12, 15)], [684, 505, -9100]);
  station.destroy();
});

test("The eastern domes slew north, slide apart and expose their co-aligned solar objectives", () => {
  const { renderer, types } = lab();
  const station = createSolar(renderer, () => 180);
  const rows = station.update(approach, 4, 0, 0);
  const lenses = rows.find((row) => row.pbr && types.get(row.pbr) === 1404);
  assert.ok(lenses);
  assert.equal(lenses.instances.length, 2);
  const radius = ([x, , z]: Vec3) => Math.hypot(x - 1635, z + 8463);
  const shells = rows.filter(
    (row) => row !== lenses && row.instances.length === 2 && row.instances[0].model[13] === 277,
  );
  const gap = () =>
    shells.filter((row) => {
      const m = row.instances[0].model;
      return radius([m[12], m[13], m[14]]) > 12;
    }).length;
  assert.equal(gap(), 0);
  station.update(approach, 4, 1, 0);
  assert.equal(gap(), 2);
  const length = Math.hypot(0.12, 0.24, 1);
  for (const { model: m } of lenses.instances) {
    const scale = Math.hypot(m[8], m[9], m[10]);
    assert.ok(Math.abs(m[8] / scale - 0.12 / length) < 1e-5);
    assert.ok(Math.abs(m[9] / scale - 0.24 / length) < 1e-5);
    assert.ok(Math.abs(m[10] / scale + 1 / length) < 1e-5);
  }
  station.update(approach, 4, 0, 0);
  assert.equal(gap(), 0);
  station.destroy();
});

test("Slewing the secondary telescope keeps its counterweight above the azimuth deck", () => {
  const { renderer, inspect, types } = lab();
  const station = createSolar(renderer, () => 180);
  for (const active of [0, 0.32, 0.57, 0.75, 1]) {
    const row = station
      .update(approach, 0, active, 0)
      .find((row) => row.pbr && types.get(row.pbr) === 1404);
    assert.ok(row);
    let bottom = Infinity;
    inspect(row, ([, y, z]) => {
      if (z > -8700) bottom = Math.min(bottom, y);
    });
    assert.ok(bottom > 277);
  }
  station.destroy();
});

test("Calibration lights respond to the scan without changing the certified landing height", () => {
  const { renderer, inspect, types } = lab();
  const station = createSolar(renderer, () => 180);
  const pad = station
    .update(solarSite, 0, 0, 0)
    .find((row) => row.pbr && types.get(row.pbr) === 1405);
  assert.ok(pad);
  let radius = 0;
  inspect(pad, ([x, y, z]) => {
    assert.equal(y, solarSite[1]);
    radius = Math.max(radius, Math.hypot(x - solarSite[0], z - solarSite[2]));
  });
  assert.ok(radius > 31 && radius <= 34);
  assert.equal(pad.instances[0].parameter, 0);
  const matrix = pad.instances[0].model.slice();
  station.update(solarSite, 1, 1, 0);
  assert.equal(pad.instances[0].parameter, 1);
  assert.equal(pad.instances[0].emissive ?? 0, 0);
  const version = pad.revision;
  station.update(solarSite, 2, 1, 0);
  assert.equal(pad.revision, version);
  assert.deepEqual(pad.instances[0].model, matrix);
  station.destroy();
});

test("A service bridge connects the dome gallery and lab above the open loading yards", () => {
  const { renderer, inspect } = lab();
  const station = createSolar(renderer, () => 180);
  const span = new Set<number>();
  let apron = 0;
  for (const row of station.update(solarSite, 4, 1, 0)) {
    if (row.instances.length > 32) continue;
    inspect(row, ([x, y, z]) => {
      if (Math.abs(z + 8463) > 29 || y < 190) return;
      const u = x - 1200;
      if (u > 275 && u < 349 && y > 216 && y < 252) span.add(Math.floor(u / 11));
      if (u < -100 && u > -261 && y > 208 && y < 246) apron++;
    });
  }
  assert.ok(span.size >= 6 && apron > 70);
  station.destroy();
});

test("The station name and paired bearing numbers are suspended over the approach without intruding on the tunnel", () => {
  const { renderer, inspect, types } = lab();
  const station = createSolar(renderer, () => 180);
  let west = 0,
    east = 0;
  const letters = new Set<number>();
  for (const row of station.update(approach, 20, 1, 0)) {
    if (!row.pbr || types.get(row.pbr) !== 1406) continue;
    inspect(row, ([x, y, z]) => {
      assert.ok(y < 345);
      if (Math.abs(x - 1200) < 85 && Math.abs(z + 8750) < 22 && y > 305)
        letters.add(Math.floor(x / 13));
      if (y < 266 || y > 306) return;
      if (x > 1390) east++;
      if (x < 1010) west++;
    });
  }
  assert.ok(west > 32 && east > 32 && letters.size >= 8);
  station.destroy();
});

test("Both service courts slope from their building thresholds to the service road", () => {
  const { renderer, inspect } = lab();
  const station = createSolar(renderer, () => 180);
  try {
    const rows = station.update(approach, 0, 0, 0);
    for (const [center, threshold, height] of [
      [1002, -8370.5, 183.565],
      [1383, -8404, 184.5],
    ]) {
      const sides = new Set<number>();
      let runout = 0;
      for (const row of rows)
        inspect(row, ([x, y, z]) => {
          const edge = Math.abs(x - center);
          if (edge < 75 || edge > 84) return;
          if (Math.abs(z - threshold) < 0.02 && Math.abs(y - height) < 0.02)
            sides.add(Math.sign(x - center));
          if (z > threshold + 120 && z < threshold + 155 && y > 180.2 && y < 180.4) runout++;
        });
      assert.equal(sides.size, 2);
      assert.ok(runout >= 2);
    }
  } finally {
    station.destroy();
  }
});

test("The gantry holds a spare optic beside the central opening", () => {
  const { renderer, inspect } = lab();
  const station = createSolar(renderer, () => 180);
  try {
    let headroom = Infinity,
      diameter = 0;
    for (const row of station.update(approach, 0, 0, 0))
      inspect(row, ([x, y, z]) => {
        if (Math.abs(z + 8294) > 8 || y < 181) return;
        if (Math.abs(x - 1002) < 12) headroom = Math.min(headroom, y - 180);
        if (Math.abs(x - 1034) < 12 && y < 204) diameter = Math.max(diameter, y - 180);
      });
    assert.ok(headroom > 22 && headroom < 32);
    assert.ok(diameter > 19);
  } finally {
    station.destroy();
  }
});

test("Shared tugs sit on the hangar apron inside their service bays", () => {
  const { renderer, inspect } = lab();
  const station = createSolar(renderer, () => 180);
  const apron = station
    .update(approach, 0, 0, 0)
    .find(
      ({ instances }) =>
        instances.length >= 3 &&
        instances.every(
          ({ model: m }) => m[14] > -8412 && m[14] < -8373 && m[12] > 900 && m[12] < 1100,
        ),
    );
  assert.ok(apron);
  let low = Infinity,
    high = -Infinity;
  inspect(apron, ([, y]) => {
    low = Math.min(low, y);
    high = Math.max(high, y);
  });
  assert.ok(Math.abs(low - 183.565) < 0.04 && high > 187 && high < 190);
  station.destroy();
});

test("Forced-draft cooling rotors turn on local shafts, pause and play backwards without drift", () => {
  const { renderer, types } = lab();
  const station = createSolar(renderer, () => 180);
  const rows = station.update(approach, 2, 0.68, 0);
  const fans = rows.find((row) => row.pbr && types.get(row.pbr) === 1407);
  assert.ok(fans);
  assert.ok(fans.instances.length >= 4);
  const initial = fans.instances.map(({ model }) => model.slice());
  station.update(approach, 5, 0.68, 0);
  for (const [i, { model }] of fans.instances.entries()) {
    assert.deepEqual(model.subarray(12), initial[i].subarray(12));
    assert.notDeepEqual(model.subarray(0, 3), initial[i].subarray(0, 3));
  }
  const version = fans.revision;
  station.update(approach, 5, 0.68, 0);
  assert.equal(fans.revision, version);
  station.update(approach, 2, 0.68, 0);
  assert.deepEqual(
    fans.instances.map((i) => i.model),
    initial,
  );
  station.destroy();
});

test("Steam starts above the fans, takes no shadow pages, and follows thermal load without moving geometry", () => {
  const { renderer, types } = lab();
  const station = createSolar(renderer, () => 180);
  const rows = station.update(approach, 0, 0, 0);
  const steam = rows.find((row) => row.pbr && types.get(row.pbr) === 1408);
  const fans = rows.find((row) => row.pbr && types.get(row.pbr) === 1407);
  assert.ok(steam && fans);
  assert.ok(steam.transparent && !steam.castShadow);
  assert.equal(steam.instances.length, fans.instances.length);
  const cold = steam.instances[0].parameter ?? 0;
  station.update(approach, 2, 1, 0);
  for (const [i, { model: m, parameter }] of steam.instances.entries()) {
    const fan = fans.instances[i].model;
    assert.ok((parameter ?? 0) > cold + 0.6);
    assert.ok(Math.abs(m[12] - fan[12]) < 40 && Math.abs(m[14] - fan[14]) < 0.1);
    assert.ok(m[13] - m[5] * 88 > fan[13]);
  }
  const revision = steam.revision;
  station.update(approach, 5, 1, 0);
  assert.equal(steam.revision, revision);
  station.destroy();
});

test("Only an active observatory extends the coronal sensors above the rim during totality", () => {
  const { renderer, inspect, types } = lab();
  const station = createSolar(renderer, () => 180);
  function crest(active: number, obscuration: number, darkness = obscuration) {
    let peak = 0;
    for (const row of station.update(approach, 3, active, obscuration, darkness)) {
      if (!row.pbr || types.get(row.pbr) !== 1409) continue;
      inspect(row, ([, height]) => {
        peak = Math.max(peak, height);
      });
    }
    return peak;
  }
  const ready = crest(1, 0);
  assert.equal(crest(0, 1), crest(0, 0));
  assert.ok(ready > 690 && crest(1, 1) > ready + 27);
  assert.equal(ready, crest(1, 0));
  const day = station.lights().reduce((n, p) => n + p.intensity, 0);
  assert.equal(ready, crest(1, 0, 1));
  assert.ok(station.lights().reduce((n, p) => n + p.intensity, 0) > day * 2);
  station.destroy();
});

test("The night watch follows the tilted rim, lights nearby work areas and powers down out of range", () => {
  const { renderer } = lab();
  const station = createSolar(renderer, () => 180);
  const shot = (eye: Vec3, active: number, eclipse: number) => {
    station.update(eye, 11, active, eclipse);
    return structuredClone(station.lights());
  };
  const point: Vec3 = [1080, 308, -7750];
  const asleep = shot(point, 0, 0);
  const total = shot(point, 1, 1);
  assert.ok(total.length >= 20 && total.length <= 32);
  assert.ok(
    total.every(
      (p) =>
        p.type === "point" &&
        p.radius > 0 &&
        p.intensity > 0 &&
        [...p.position, ...p.color, p.intensity, p.radius].every(Number.isFinite),
    ),
  );
  const brightest = (lights: typeof total) => Math.max(...lights.map((p) => p.intensity));
  assert.ok(brightest(total) > brightest(asleep) * 2);
  assert.ok(total.some(({ position: [x, y, z] }) => y > 600 && x > 980 && x < 1430 && z > -8750));
  for (const p of [
    [1034, 192, -8294],
    [1441, 190, -8322],
  ] as const) {
    const service = shot(p, 1, 1);
    assert.ok(service.length <= 30);
    assert.ok(
      service.some(({ position: [x, y, z] }) => Math.hypot(x - p[0], y - p[1], z - p[2]) < 23),
    );
  }
  const close = shot(solarSite, 1, 1);
  assert.ok(close.some(({ position: [x, y, z] }) => Math.hypot(x - 1200, y - 252, z + 8360) < 38));
  assert.equal(shot([-5000, 400, 5460], 1, 1).length, 0);
  assert.deepEqual(shot(point, 1, 1), total);
  station.destroy();
});

test("The observatory keeps glazing, cladding and mounting plates at distinct depths", () => {
  const { renderer, data } = lab();
  const site = createSolar(renderer, () => 180);
  try {
    for (const mesh of data.values()) assertDistinctFaces(mesh);
  } finally {
    site.destroy();
  }
});
