import assert from "node:assert/strict";
import { test } from "node:test";
import { coastLight } from "../../light.ts";
import { coastPoint, planting } from "../../riviera.ts";
import { distanceToRoad, station, trackPosition } from "../../road.ts";
import { survey } from "../../town/plan.ts";
import { grandstand, point, stands } from "../stands.ts";

test("six canopy halls keep a walkway clear of the circuit, bars and adjacent terraces", () => {
  const { parcels } = survey();
  const mesh = grandstand();
  assert.ok(mesh.vertices.every(Number.isFinite) && mesh.indices.length / 3 < 32000);
  assert.ok(stands.length >= 6);
  let end = -1e6;
  for (const site of stands) {
    let front = 1e6,
      back = -1e6,
      min = 1e6,
      max = -1e6,
      rooted = false;
    for (let i = 0; i < mesh.vertices.length; i += 12) {
      const p = point(site, mesh.vertices[i], mesh.vertices[i + 1], mesh.vertices[i + 2]);
      const d = station(p, site.d),
        lane = distanceToRoad(p, d);
      front = Math.min(front, d);
      back = Math.max(back, d);
      min = Math.min(min, lane);
      max = Math.max(max, lane);
      if (p[1] < coastPoint(d, lane)[1]) rooted = true;
    }
    assert.ok(end + 0.12 < front, `Overlapping stands at ${site.d}`);
    end = back;
    assert.ok(min >= -27 && max <= -10.72, `Intrudes on the road at ${site.d}: ${min},${max}`);
    assert.ok(rooted);
    for (const lot of parcels) {
      if (lot.lane > 0) continue;
      assert.ok(
        lot.d + lot.width * 0.53 < front || lot.d - lot.width * 0.53 > back,
        `Overlaps ${lot.type} by ${site.d}`,
      );
    }
  }
});

test("palm crowns stay out of the viewing corridor of the canopy halls", () => {
  for (const p of planting()) {
    if (p.kind !== "palm") continue;
    const d = station(p.position);
    if (distanceToRoad(p.position, d) > 0) continue;
    assert.ok(stands.every((s) => Math.abs(d - s.d) > 12.8));
  }
});

test("the evening sun reaches the bodywork through a gap in the starting terrace", () => {
  const [x, y, z] = trackPosition(0, 0, 0.76);
  const [a, b, c] = coastLight("").sky.sunDirection;
  for (const s of stands.filter((s) => s.d < 100)) {
    const { vertices } = grandstand(s.open);
    let clearance = Infinity;
    for (let k = 0; k < vertices.length; k += 12) {
      const [px, py, pz] = point(s, vertices[k], vertices[k + 1], vertices[k + 2]);
      const t = (py - y) / b;
      if (t > 0) clearance = Math.min(clearance, Math.hypot(px - x - a * t, pz - z - c * t));
    }
    assert.ok(clearance > 1.4, `Roof edge is only ${clearance}m from the sunline`);
  }
});

test("open terraces leave the menu sunline and two timing towers clear of tall structures", () => {
  for (const s of stands.filter((s) => s.open)) {
    assert.equal(s.rows, 4);
    const m = grandstand(s.open);
    for (let k = 0; k < m.vertices.length; k += 12) {
      assert.ok(m.vertices[k + 1] < 4.35);
    }
  }
  assert.ok(stands.some((s) => s.open && s.d > 15 && s.d < 34));
  assert.ok(stands.some((s) => s.open && s.d > 1815));
});
