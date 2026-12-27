import assert from "node:assert/strict";
import { test } from "node:test";
import { compileMesh } from "@crystal/streaming/compiler";

// Adjacent strips share positions, but each has a separate mirrored UV chart.
function panels(height = 0) {
  const vertices: number[] = [],
    indices: number[] = [],
    tangents: number[] = [];
  for (let panel = 0; panel < 10; panel++) {
    const sign = panel % 2 ? -1 : 1;
    for (let j = 0; j <= 24; j++)
      for (let i = 0; i <= 4; i++) {
        const id = vertices.length / 12,
          x = (4 * panel + i) / 40,
          y = j / 24;
        const z = height * Math.sin(x * 17) * Math.cos(y * 12);
        vertices.push(x, y, z, 0, 0, 1, sign > 0 ? i / 4 : 1 - i / 4, y, panel, 1, 1, 1);
        tangents.push(sign, 0, 0, sign);
        if (i && j) indices.push(id - 6, id - 5, id, id - 6, id, id - 1);
      }
  }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
    tangents: new Float32Array(tangents),
  };
}

function outline(faces: number[]) {
  const open = new Map<number, number>();
  for (let i = 0; i < faces.length; i++) {
    const a = faces[i],
      b = faces[i % 3 === 2 ? i - 2 : i + 1];
    const key = Math.min(a, b) * 2048 + Math.max(a, b);
    const count = (open.get(key) ?? 0) + (a < b ? 1 : -1);
    if (count) open.set(key, count);
    else open.delete(key);
  }
  return open;
}

const options = { leafTriangles: 128, metric: "surface" } as const;

test("Surface cuts coarsen paired UV seams while keeping every mixed cut sealed", () => {
  const mesh = panels(0.018);
  const { manifest, pages } = compileMesh(mesh, options);
  const root = manifest.pages[0];
  assert.ok(root.triangles < 410, `Too many locked chart edges: ${root.triangles}`);
  const originals = new Map<string, number>();
  for (let i = 0; i < mesh.vertices.length; i += 12)
    originals.set(mesh.vertices.subarray(i, i + 12).join(), i / 12);
  const decoded = manifest.pages.map(({ vertices: n, id }) => {
    const v = new Float32Array(pages[id].buffer, 0, n * 12);
    const tangent = new Float32Array(pages[id].buffer, n * 48, n * 4);
    const faces = new Uint32Array(pages[id].buffer, n * 64);
    const indices = Array.from({ length: n }, (_, i) => {
      const source = originals.get(v.subarray(i * 12, i * 12 + 12).join());
      assert.ok(source !== undefined);
      assert.deepEqual(
        tangent.subarray(i * 4, i * 4 + 4),
        mesh.tangents.subarray(source * 4, source * 4 + 4),
      );
      return Math.round(v[i * 12] * 40) + 41 * Math.round(v[i * 12 + 1] * 24);
    });
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i] * 12,
        b = faces[i + 1] * 12,
        c = faces[i + 2] * 12;
      assert.ok(v[a + 8] === v[b + 8] && v[a + 8] === v[c + 8], "UV charts crossed");
      assert.ok(
        (v[b] - v[a]) * (v[c + 1] - v[a + 1]) > (v[c] - v[a]) * (v[b + 1] - v[a + 1]),
        "Inverted triangle",
      );
    }
    return Array.from(faces, (local) => indices[local]);
  });
  assert.equal(outline(decoded[0]).size, 128, "Original perimeter changed");
  let fine = 0;
  for (const page of manifest.pages) {
    if (!page.children.length) {
      assert.equal(page.error, 0);
      fine += page.triangles;
      continue;
    }
    assert.deepEqual(
      outline(decoded[page.id]),
      outline(page.children.flatMap((id) => decoded[id])),
    );
    for (const id of page.children) assert.ok(page.error >= manifest.pages[id].error);
  }
  assert.equal(fine, mesh.indices.length / 3);
});

test("Coplanar reductions measure surface deviation while retaining the exact leaf cut", () => {
  const mesh = panels();
  const result = compileMesh(mesh, options);
  const root = result.manifest.pages[0];
  assert.ok(root.error > 0 && root.error < 0.01, `Plane error: ${root.error}`);
  assert.ok(root.children.length > 0);
  assert.deepEqual(result, compileMesh(mesh, options));
  assert.throws(() => compileMesh(mesh, { metric: "garbage" as "surface" }), RangeError);
});

test("Surface partitions fill the requested leaf budget without extra small pages", () => {
  const mesh = panels(0.03);
  const { manifest } = compileMesh(mesh, options);
  const leaves = manifest.pages.filter((page) => !page.children.length);
  assert.equal(leaves.length, Math.ceil(mesh.indices.length / 3 / options.leafTriangles));
  assert.ok(leaves.every(({ triangles }) => triangles === options.leafTriangles));
});

test("A collapsed apex measures the distance to the surviving face at any scale", () => {
  for (const scale of [0.03125, 1, 64]) {
    const apex = [0, 0, scale / 8],
      vertices = [...apex, 0, 0, 1, 0, 0, 1, 1, 1, 1],
      indices: number[] = [];
    for (let i = 0; i < 12; i++) {
      const angle = (i / 6) * Math.PI;
      vertices.push(scale * Math.cos(angle), scale * Math.sin(angle), 0, 0, 0, 1, 0, 0, 1, 1, 1, 1);
      indices.push(0, i + 1, ((i + 1) % 12) + 1);
    }
    const mesh = { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
    const { manifest } = compileMesh(mesh, { metric: "surface", leafTriangles: 6 });
    assert.equal(manifest.pages[0].triangles, 10);
    assert.ok(Math.abs(manifest.pages[0].error - scale / 8) < 1e-8);
  }
});

test("A chart junction stays locked but the next seam pair can move away from it", () => {
  const xy = [
    [0, 0],
    [0, 1],
    [-1, 1],
    [-1, -1],
    [0, -1],
    [0, 0],
    [0, -1],
    [1, -1],
    [1, 1],
    [0, 1],
    [0, -1],
    [-1, -2],
    [1, -2],
  ];
  const mesh = {
    vertices: new Float32Array(
      xy.flatMap(([x, y], i) => [x, y, 0, 0, 0, 1, x, y, Math.floor(i / 5), 0, 0, 1]),
    ),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3, 0, 3, 4, 5, 6, 7, 5, 7, 8, 5, 8, 9, 10, 11, 12]),
  };
  const { manifest, pages } = compileMesh(mesh, { metric: "surface", leafTriangles: 4 });
  const root = manifest.pages[0];
  assert.equal(root.triangles, 5);
  const p = new Float32Array(pages[0].buffer, 0, root.vertices * 12);
  let junctions = 0;
  for (let i = 0; i < p.length; i += 12) if (p[i] === 0 && p[i + 1] === -1) junctions++;
  assert.equal(junctions, 3);
});
