import assert from "node:assert/strict";
import { test } from "node:test";
import { district, type Pad } from "../district.ts";
import { course } from "../road.ts";
import { quarryHeight, quarrySite } from "../terrain.ts";

function conflict(a: Pad, b: Pad) {
  return Math.abs(a[0] - b[0]) * 2 < a[2] + b[2] && Math.abs(a[1] - b[1]) * 2 < a[4] + b[4];
}

test("the southern district sits on the apron without sharing building footprints or occupying the haul road", () => {
  const [cx, , cz] = quarrySite;
  const path = course();
  const lots = Object.values(district).flat();
  assert.ok(lots.length >= 24);
  for (const [i, site] of lots.entries()) {
    const [x, z, w, h, d] = site;
    assert.ok(h > 0 && w > 0 && d > 0);
    for (const sx of [-w / 2, w / 2])
      for (const sz of [-d / 2, d / 2]) {
        assert.ok(Math.hypot(x + sx, z + sz) < 2800);
        assert.equal(quarryHeight(cx + x + sx, cz + z + sz), 365);
      }
    assert.ok(
      path.every((p) => Math.abs(x - p.x) > w * 0.5 + 32 || Math.abs(z - p.z) > d * 0.5 + 32),
      site.join(),
    );
    for (const earlier of lots.slice(0, i))
      assert.ok(!conflict(site, earlier), [site, earlier].join(" vs "));
  }
});

test("the tallest quenching stacks are separated from the cargo transfer house", () => {
  const stack = district.stack;
  assert.ok(stack.length >= 2 && Math.max(...stack.map(([, , , h]) => h)) > 220);
  const [x, z] = district.crusher[0];
  assert.ok(Math.abs(x + 263) < 18 && Math.abs(z - 2229) < 18);
});

test("district assemblies honour their declared envelopes and keep hollow stacks open at the rim", async () => {
  const { facilities } = await import("../plant.ts");
  for (const [name, factory] of Object.entries(facilities)) {
    const {
      base,
      detail,
      size: [w, h, d],
    } = factory();
    let crown = 0;
    for (const mesh of [base, detail]) {
      const v = mesh.vertices;
      for (let i = 0; i < v.length; i += 12) {
        crown = Math.max(crown, v[i + 1]);
        assert.ok(Math.abs(v[i]) < w * 0.58 && Math.abs(v[i + 2]) < d * 0.58, name);
        assert.ok(v[i + 1] > -3 && v[i + 1] < h * 1.083, name);
        if (name === "stack" && v[i + 1] > h * 0.94) assert.ok(Math.hypot(v[i], v[i + 2]) > 3);
      }
    }
    assert.ok(crown > h * 0.94, name);
  }
});

test("each yard parcel has an assembly, including service halls and transfer buildings", async () => {
  const { facilities } = await import("../plant.ts");
  assert.deepEqual(Object.keys(facilities).sort(), Object.keys(district).sort());
});

test("the works mix laboratories, sawtooth machine halls and loading depots on the same street grid", async () => {
  const { workshops } = await import("../works.ts");
  const assignments = district.hall.map((pad) => workshops(pad));
  assert.equal(new Set(assignments).size, 3);
  for (const draw of new Set(assignments)) {
    const {
      base,
      detail,
      size: [w, h, d],
    } = draw();
    for (const mesh of [base, detail]) {
      const v = mesh.vertices;
      for (let i = 0; i < v.length; i += 12) {
        assert.ok(Math.abs(v[i]) < 0.58 * w && Math.abs(v[i + 2]) < 0.58 * d);
        assert.ok(v[i + 1] > -3 && v[i + 1] < 1.083 * h);
      }
    }
  }
});

test("service streets clear the plant envelopes and tie every side street to the central avenue", async () => {
  const { avenue, streets } = await import("../paving.ts");
  const lots = Object.values(district).flat();
  for (const [x, z, length] of streets) {
    assert.ok(Math.abs(z - avenue) <= length / 2);
    const road: Pad = [x, z, 18, 0.2, length];
    for (const lot of lots) assert.ok(!conflict(lot, road), [lot, road].join(" vs "));
  }
});

test("the service galleries leave a fly-through gap on the central avenue", async () => {
  const { galleries } = await import("../pipes.ts");
  const { avenue } = await import("../paving.ts");
  assert.ok(galleries.length >= 2);
  for (const [[x, y, z], [u, h, v]] of galleries) {
    const t = (avenue - z) / (v - z);
    assert.ok(t > 0 && t < 1);
    assert.ok(y + (h - y) * t > 29);
    for (const [a, b] of [
      [x, z],
      [u, v],
    ]) {
      assert.ok(
        district.hall
          .concat(district.crusher)
          .some(([px, pz, w, , d]) => Math.abs(px - a) <= w / 2 && Math.abs(pz - b) <= d / 2),
      );
    }
  }
});
