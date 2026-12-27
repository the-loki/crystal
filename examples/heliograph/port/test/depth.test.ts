import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Batch } from "@crystal/renderer";
import { createPort, portSite } from "../index.ts";
import { recorder } from "./site.ts";

type Point = readonly [number, number];
interface Face {
  z: number;
  paint: string;
  material: Batch["pbr"];
  corners: Point[];
}

// Project parallel walls and floors in world metres. Shared edges and opposing
// faces are legal. Positive area in both separating-axis tests is not.
function separated(left: Face, right: Face) {
  return left.corners.some(([x, y], i) => {
    const [u, v] = left.corners[(i + 1) % 3];
    return right.corners.every(([a, b]) => (u - x) * (b - y) - (v - y) * (a - x) <= 0.000001);
  });
}

function surfaces(rows: readonly Batch[], render: ReturnType<typeof recorder>) {
  const planes = Array.from({ length: 6 }, (): Face[] => []);
  for (const { mesh, pbr, instances } of rows) {
    const data = render.meshes.get(mesh);
    assert.ok(data);
    const { vertices: v, indices } = data;
    for (const { model } of instances) {
      const points: Vec3[] = [];
      for (let i = 0; i < v.length; i += 12)
        points.push(transformPoint(model, [v[i], v[i + 1], v[i + 2]]));
      for (let i = 0; i < indices.length; i += 3) {
        const a = points[indices[i]],
          b = points[indices[i + 1]],
          c = points[indices[i + 2]];
        for (let k = 0; k < 3; k++) {
          if (Math.max(Math.abs(a[k] - b[k]), Math.abs(a[k] - c[k])) > 0.00001) continue;
          const x = (k + 1) % 3,
            y = (k + 2) % 3;
          const area = (b[x] - a[x]) * (c[y] - a[y]) - (b[y] - a[y]) * (c[x] - a[x]);
          if (Math.abs(area) < 0.002) continue;
          const offset = indices[i] * 12 + 8;
          const paint = v.subarray(offset, offset + 4).join();
          const corners: Point[] = [
            [a[x], a[y]],
            [b[x], b[y]],
            [c[x], c[y]],
          ];
          if (area < 0) corners.reverse();
          planes[2 * k + Number(area < 0)].push({ z: a[k], paint, material: pbr, corners });
        }
      }
    }
  }
  return planes;
}

test("runway, apron, structures and markings have distinct depth for overlapping finishes", () => {
  const render = recorder();
  const port = createPort(render, () => 512);
  const rows = port.update(portSite, 1, 0, portSite, 0);
  const conflicts = new Set<string>();
  for (const [axis, faces] of surfaces(rows, render).entries()) {
    faces.sort((a, b) => a.z - b.z);
    for (const [i, a] of faces.entries()) {
      for (let j = i + 1; j < faces.length; j++) {
        const b = faces[j];
        if (b.z - a.z > 0.00401) break;
        if (a.paint === b.paint && a.material === b.material) continue;
        if (!separated(a, b) && !separated(b, a)) {
          const k = axis >> 1;
          conflicts.add(`${"XYZ"[k]}=${(a.z - portSite[k]).toFixed(3)}`);
        }
      }
    }
  }
  port.destroy();
  assert.deepEqual([...conflicts], []);
});
