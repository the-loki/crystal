import assert from "node:assert/strict";
import { test } from "node:test";
import { box, sphere, surface } from "@crystal/geometry";
import type { MeshData } from "@crystal/renderer";
import { compileMesh } from "@crystal/streaming/compiler";

function cliff(n = 32) {
  const base = surface(
    n,
    n,
    (u, v) => [u * 4, Math.sin(u * 10 + v * 4) * 0.21 + Math.cos(v * 18) * 0.065, -4 * v],
    (u, v) => [u, v, 1 - u, 0.3 + v * 0.7],
  );
  const count = base.vertices.length / 12;
  const tangents = Float32Array.from({ length: count * 4 }, (_, i) => [1, 0, 0, 1][i % 4]);
  const vertexAlpha = Float32Array.from({ length: count }, (_, i) => i / count);
  return { ...base, tangents, vertexAlpha };
}

function edges(indices: Iterable<number>) {
  const list = Array.from(indices),
    counts = new Map<string, number>();
  for (let i = 0; i < list.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = list[i + j],
        b = list[i + ((j + 1) % 3)];
      const key = a < b ? `${a}/${b}` : `${b}/${a}`;
      const n = (counts.get(key) ?? 0) + (a < b ? 1 : -1);
      if (!n) counts.delete(key);
      else counts.set(key, n);
    }
  return counts;
}

function decode(result: ReturnType<typeof compileMesh>, mesh: MeshData) {
  const ids = new Map<string, number>();
  for (let i = 0; i < mesh.vertices.length; i += 12)
    ids.set(mesh.vertices.subarray(i, i + 12).join(), i / 12);
  return result.manifest.pages.map((page, i) => {
    const data = result.pages[i];
    const n = page.vertices;
    const floats = new Float32Array(data.buffer, data.byteOffset, n * 12);
    const order = Array.from({ length: n }, (_, v) => {
      const id = ids.get(floats.subarray(v * 12, v * 12 + 12).join());
      assert.ok(id !== undefined, "Original attributes must survive compaction");
      return id;
    });
    const indices = new Uint32Array(
      data.buffer,
      data.byteOffset + data.byteLength - page.triangles * 12,
      page.triangles * 3,
    );
    return { order, faces: Array.from(indices, (j) => order[j]) };
  });
}

test("All mixed cuts preserve source boundaries, winding, attributes and a local displacement bound", () => {
  const mesh = cliff();
  const copy = structuredClone(mesh);
  const result = compileMesh(mesh, { leafTriangles: 128 });
  const { manifest, pages } = result;
  const original = mesh.indices.length / 3;
  assert.deepEqual(mesh, copy);
  assert.deepEqual(result, compileMesh(mesh, { leafTriangles: 128 }));
  assert.ok(manifest.pages.length >= 15);
  assert.ok(manifest.pages[0].triangles < original * 0.22);
  assert.deepEqual(JSON.parse(JSON.stringify(manifest)), manifest);
  const geometry = decode(result, mesh);
  let offset = 0;
  for (const [i, page] of manifest.pages.entries()) {
    assert.equal(page.id, i);
    assert.equal(page.bytes, pages[i].byteLength);
    assert.equal(page.offset, offset);
    offset += page.bytes;
    const { order, faces } = geometry[i];
    const n = page.vertices;
    const tangent = new Float32Array(pages[i].buffer, n * 48, n * 4);
    const alpha = new Float32Array(pages[i].buffer, n * 64, n);
    for (const [j, id] of order.entries()) {
      assert.equal(alpha[j], mesh.vertexAlpha[id]);
      assert.deepEqual(
        tangent.subarray(j * 4, j * 4 + 4),
        mesh.tangents.subarray(id * 4, id * 4 + 4),
      );
    }
    if (page.children.length) {
      const fine = page.children.flatMap((id) => geometry[id].faces);
      assert.deepEqual(edges(faces), edges(fine));
      for (const child of page.children) assert.ok(manifest.pages[child].error <= page.error);
      assert.ok(page.error > 0);
      for (let j = 0; j < faces.length; j += 3) {
        const p = faces[j] * 12,
          q = faces[j + 1] * 12,
          r = faces[j + 2] * 12,
          v = mesh.vertices;
        assert.ok(
          (v[q + 2] - v[p + 2]) * (v[r] - v[p]) - (v[r + 2] - v[p + 2]) * (v[q] - v[p]) > 0,
          "Fold-over",
        );
      }
    } else assert.equal(page.error, 0);
  }
  function exterior(id: number): number[] {
    const p = manifest.pages[id];
    const all = p.children.length ? p.children.flatMap(exterior) : geometry[id].faces;
    const v = mesh.vertices;
    for (const a of new Set(all))
      assert.ok(
        geometry[id].order.some((b) => {
          const d = Math.hypot(
            v[a * 12] - v[b * 12],
            v[12 * a + 1] - v[12 * b + 1],
            v[12 * a + 2] - v[12 * b + 2],
          );
          return d <= p.error + 1e-8;
        }),
        "A vertex exceeded its page's error bound",
      );
    return all;
  }
  const finest = exterior(0);
  const triangles = (faces: ArrayLike<number>) =>
    Array.from({ length: faces.length / 3 }, (_, i) =>
      [faces[3 * i], faces[3 * i + 1], faces[3 * i + 2]].join(),
    ).sort();
  assert.deepEqual(triangles(finest), triangles(mesh.indices));
  assert.deepEqual(edges(geometry[0].faces), edges(mesh.indices));
});

test("Independent UV seams remain pinned and tiny assets stay exact", () => {
  const ball = sphere(1, 36, 24);
  const result = compileMesh(ball, { leafTriangles: 128 });
  const pages = decode(result, ball);
  assert.deepEqual(edges(pages[0].faces), edges(ball.indices));
  assert.ok(pages[0].faces.length < ball.indices.length * 0.45);
  const cube = box([1, 2, 1]);
  const leaf = compileMesh(cube);
  assert.equal(leaf.pages.length, 1);
  assert.equal(leaf.manifest.pages[0].error, 0);
  assert.equal(leaf.manifest.pages[0].triangles, 12);
});

test("Reject malformed geometry and out-of-range offline settings", () => {
  const mesh = cliff(4);
  assert.throws(() => compileMesh(mesh, { leafTriangles: 0 }), RangeError);
  assert.throws(() => compileMesh({ ...mesh, indices: new Uint32Array([0, 1, 1000]) }), RangeError);
  assert.throws(() => compileMesh({ ...mesh, vertices: new Float32Array(23) }), RangeError);
  assert.throws(() => compileMesh({ ...mesh, tangents: new Float32Array(10) }), RangeError);
  mesh.vertexAlpha[0] = NaN;
  assert.throws(() => compileMesh(mesh), RangeError);
});

test("Dense open borders do not consume the whole triangle budget and erase the interior", () => {
  const mesh = surface(64, 64, (u, v) => [u, 0.12 * Math.sin(u * 10) * Math.cos(v * 15), -v]);
  const result = compileMesh(mesh, { leafTriangles: 128 });
  const root = result.manifest.pages[0];
  const page = new Float32Array(result.pages[0].buffer, 0, root.vertices * 12);
  let interior = 0;
  for (let i = 0; i < page.length; i += 12)
    if (page[i] > 0.22 && page[i] < 0.78 && page[i + 2] < -0.22 && page[i + 2] > -0.78) interior++;
  const indices = new Uint32Array(result.pages[0].buffer, page.byteLength);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 12,
      b = indices[i + 1] * 12,
      c = indices[i + 2] * 12;
    const x = page[b] - page[a],
      y = page[b + 1] - page[a + 1],
      z = page[b + 2] - page[a + 2];
    const u = page[c] - page[a],
      v = page[c + 1] - page[a + 1],
      w = page[c + 2] - page[a + 2];
    const area = Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u);
    const longest = Math.max(
      Math.hypot(x, y, z),
      Math.hypot(u, v, w),
      Math.hypot(x - u, y - v, z - w),
    );
    assert.ok(area >= 0.09 * longest * longest, "Collapse created a needle triangle");
  }
  assert.ok(interior >= 4, "A closed ring of locked vertices left a hollow coarse mesh");
  assert.ok(root.error < 0.35, "The root error approaches the size of the entire model");
});
