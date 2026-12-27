import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import { initial } from "../../flight/state.ts";
import { createCockpit } from "../index.ts";
import { lamps } from "../locks.ts";
import { mark } from "../placards.ts";
import { workshop } from "./workshop.ts";

function sight({
  yaw = 0,
  pitch = 0,
  throttle = 0,
  labels,
}: {
  yaw?: number;
  pitch?: number;
  throttle?: number;
  labels?: Vec3[];
} = {}) {
  const { renderer, meshes, materials } = workshop();
  const pit = createCockpit(renderer);
  const rows = pit.update({
    eye: [0, 0, 0],
    flight: { ...initial(0, 100, true), pitch: 0.04, throttle },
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
      if (labels && (kind === 2401 || kind === 2403)) {
        const power = mark("PWR", 1).vertices[8];
        for (let j = 0; j < v.length; j += 12) {
          if (Math.round(v[j + 11] * 10) === 4 && v[j + 8] === power) {
            labels.push(transformPoint(item.model, [v[j], v[j + 1], v[j + 2]]));
          }
        }
      }
      for (let i = 0; i < indices.length; i += 3) {
        const points: Vec3[] = [];
        for (let k = i; k < i + 3; k++) {
          const j = indices[k] * 12;
          const [x, y, z] = transformPoint(item.model, [v[j], v[j + 1], v[j + 2]]);
          const forward = x * Math.sin(yaw) - z * Math.cos(yaw);
          const d = forward * Math.cos(pitch) + y * Math.sin(pitch);
          const up = y * Math.cos(pitch) - forward * Math.sin(pitch);
          const side = x * Math.cos(yaw) + z * Math.sin(yaw);
          points.push([side / d, up / d, 1 / d]);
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
        surface = kind === 2402 || kind >= 2410 ? kind : layer;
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
    const hit = sight({ yaw });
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

test("All six landing lamp centres are visible through the pillar harness", () => {
  const hit = sight();
  const v = lamps().vertices;
  const size = v.length / 6;
  let visible = 0;
  for (let lamp = 0; lamp < 6; lamp++) {
    let x = 0,
      y = 0,
      z = 0;
    for (let i = lamp * size; i < (lamp + 1) * size; i += 12) {
      x += v[i];
      y += v[i + 1];
      z += v[i + 2];
    }
    if (hit(-x / z, -y / z) === 2402) visible++;
  }
  assert.equal(visible, 6);
});

test("The power legend is readable with the thrust lever at idle, half and full power", () => {
  for (const throttle of [0, 0.5, 1]) {
    const labels: Vec3[] = [];
    const hit = sight({ throttle, labels });
    assert.equal(labels.length, 4);
    const centre = labels.reduce<Vec3>(([x, y, z], p) => [x + p[0], y + p[1], z + p[2]], [0, 0, 0]);
    assert.equal(hit(-centre[0] / centre[2], -centre[1] / centre[2]), 4, `hidden at ${throttle}`);
  }
});

test("The downward sight line reaches the instrument cooling grille below the approach screen", () => {
  const hit = sight({ pitch: -0.98 });
  const tags = new Set<number>();
  for (const x of [-0.21, -0.1, 0, 0.1, 0.21]) {
    for (let n = 0; n < 12; n++) {
      const kind = hit(x, -0.177 - 0.0233 * n);
      assert.ok(kind, `unsealed instrument floor at ${x},${n}`);
      tags.add(kind);
    }
  }
  assert.ok(tags.has(8) && tags.has(1), "missing vanes or recessed seal");
});
