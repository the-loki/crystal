import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { bridgeSpan, mount } from "../build.ts";
import { circuitGeometry, roadPanel } from "../circuit.ts";
import { halfWidth, road, roadEnd, roadStart, trackPosition } from "../road.ts";

test("a banked asphalt strip meets the Jolt deck with continuous texture coordinates", () => {
  const a = roadPanel(-160, 40);
  const b = roadPanel(40, 240);
  for (let i = 0; i <= 6; i++) {
    const start = (i * 201 + 200) * 12;
    for (const [j, x] of trackPosition(40, halfWidth * (i / 3 - 1)).entries())
      assert.ok(Math.abs(a.vertices[start + j] - x) < 0.00004);
    assert.ok(a.vertices[start + 4] > 0.97);
    for (const k of [0, 1, 2, 6, 7])
      assert.equal(a.vertices[start + k], b.vertices[i * 201 * 12 + k]);
  }
});
test("roadside fixtures respect bank and arbitrary beams span their end supports", () => {
  const d = 316,
    base = trackPosition(d, 7, 2);
  const model = mount(d, 7, 2);
  assert.deepEqual(transformPoint(model, [0, 0, 0]).map(Math.round), base.map(Math.round));
  const left = transformPoint(model, [1, 0, 0]);
  assert.ok(Math.abs(left[1] - base[1] - road(d).bank) < 0.002);
  const end = trackPosition(360, -8, 0.15),
    link = bridgeSpan(base, end, 0.14, 0.28);
  for (const [n, expected] of [
    [-0.5, base],
    [0.5, end],
  ] as const) {
    const p = transformPoint(link, [0, n, 0]);
    assert.ok(Math.hypot(...p.map((v, i) => v - expected[i])) < 0.0001);
  }
});
test("the whole deck, rolled safety rail and reflective posts use indexed geometry", () => {
  let triangles = 0,
    sections = 0;
  for (const piece of circuitGeometry()) {
    const { vertices, indices } = piece.mesh;
    if (piece.variant === 1) sections++;
    assert.ok(vertices.every(Number.isFinite));
    assert.ok(indices.every((i) => i < vertices.length / 12));
    triangles += indices.length / 3;
  }
  assert.equal(sections, (roadEnd - roadStart) / 200);
  assert.ok(triangles > 85000 && triangles < 450000);
});
