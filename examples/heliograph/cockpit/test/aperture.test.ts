import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import { initial } from "../../flight/state.ts";
import { createCockpit } from "../index.ts";
import { workshop } from "./workshop.ts";

function sight(yaw = 0) {
  const { renderer, meshes, materials } = workshop();
  const pit = createCockpit(renderer);
  const rows = pit.update({
    eye: [0, 0, 0],
    flight: { ...initial(0, 100, true), pitch: 0.04 },
    time: 0,
    scan: 0,
    darkness: 0,
  });
  const triangles = rows.flatMap((row) => {
    assert.ok(row.pbr);
    const data = meshes.get(row.mesh);
    const kind = materials.get(row.pbr);
    assert.ok(data && kind);
    const { vertices: v, indices } = data;
    return row.instances.flatMap((item) => {
      const planes = [];
      for (let i = 0; i < indices.length; i += 3) {
        const points: Vec3[] = [];
        for (let k = i; k < i + 3; k++) {
          const j = indices[k] * 12;
          const [x, y, z] = transformPoint(item.model, [v[j], v[j + 1], v[j + 2]]);
          const d = x * Math.sin(yaw) - z * Math.cos(yaw);
          const side = x * Math.cos(yaw) + z * Math.sin(yaw);
          points.push([side / d, y / d, 1 / d]);
        }
        if (points.some((p) => p[2] <= 0 || p[2] > 1 / 0.21)) continue;
        const [a, b, c] = points;
        const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (det > 1e-12)
          planes.push({ a, b, c, det, kind, layer: Math.round(v[indices[i] * 12 + 11] * 10) });
      }
      return planes;
    });
  });
  pit.destroy();
  return (x: number, y: number) => {
    let front = 0,
      surface = 0;
    for (const { a, b, c, det, kind, layer } of triangles) {
      const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det;
      if (u < 0 || u > 1) continue;
      const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det;
      if (v < 0 || u + v > 1) continue;
      const z = a[2] * u + b[2] * v + c[2] * (1 - u - v);
      if (z > front) {
        front = z;
        surface = kind >= 2410 ? kind : layer;
      }
    }
    return surface;
  };
}

test("The brows clear both aperture edges and the main panel stays in frame at minimum FOV", () => {
  const hit = sight();
  for (const x of [-0.69, -0.35, 0, 0.35, 0.69])
    for (const y of [-0.275, 0, 0.394]) assert.equal(hit(x, y), 0);
  for (const x of [-0.276, 0, 0.276])
    for (const y of [-0.433, -0.498, -0.543]) {
      const surface = hit(x, y);
      assert.ok(surface === 3 || surface >= 2410, `instrument hidden at ${x}, ${y} by ${surface}`);
    }
  for (const x of [-0.55, 0.55])
    for (const y of [-0.48, -0.546]) {
      const surface = hit(x, y);
      assert.ok(surface === 3 || surface >= 2410, `dial hidden at ${x}, ${y} by ${surface}`);
    }
});

test("Free-look side and rear windows meet a sealed tub below the belt line", () => {
  for (const yaw of [Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4]) {
    const hit = sight(yaw);
    for (const x of [-0.39, 0.01, 0.39])
      for (const y of [-0.57, -0.81, -1.04]) {
        assert.ok(hit(x, y), `open shell at ${yaw}, ${x}, ${y}`);
      }
    if (Math.abs(yaw) === Math.PI / 2) assert.equal(hit(0, 0), 0);
  }
});

test("The electronics harness passes behind the approach repeater through the full visible panel", () => {
  const hit = sight();
  for (const x of [-0.213, 0, 0.213])
    for (const y of [-0.89, -1.067, -1.236]) {
      assert.equal(hit(x, y), 2413, `approach display covered at ${x}, ${y}`);
    }
});
