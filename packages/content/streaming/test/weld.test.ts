import assert from "node:assert/strict";
import { test } from "node:test";
import { surface } from "@crystal/geometry";
import { compileMesh } from "@crystal/streaming/compiler";

function facets(size = 1) {
  const raw = surface(size, size, (u, v) => [u, Math.sin(u * 9) * Math.sin(v * 12) * 0.14, v]);
  const corners = raw.indices.length;
  const vertices = new Float32Array(corners * 12);
  for (const [i, index] of raw.indices.entries()) {
    vertices.set(raw.vertices.subarray(index * 12, index * 12 + 12), i * 12);
    vertices[i * 12 + 3] += i % 2 ? 0.001 : -0.001;
  }
  return { vertices, indices: Uint32Array.from({ length: corners }, (_, i) => i) };
}
const options = { weldNormalDegrees: 0.5, leafTriangles: 64, metric: "surface" } as const;

test("Welding small normal noise restores a useful coarse mesh and leaves the scanned input alone", () => {
  const mesh = facets(24);
  const original = structuredClone(mesh);
  const welded = compileMesh(mesh, options);
  assert.deepEqual(mesh, original);
  const { pages } = welded.manifest;
  assert.ok(pages[0].triangles < 240, JSON.stringify(pages[0]));
  assert.equal(
    pages.reduce((n, p) => n + (p.children.length ? 0 : p.triangles), 0),
    mesh.indices.length / 3,
  );
  assert.deepEqual(welded, compileMesh(mesh, options));
  assert.equal(
    compileMesh(mesh, { leafTriangles: 64, metric: "surface" }).manifest.pages[0].triangles,
    mesh.indices.length / 3,
  );
});

test("Only normal variation may be discarded, within the requested budget", () => {
  function vertices(mesh: ReturnType<typeof facets>) {
    return compileMesh(mesh, options).manifest.pages[0].vertices;
  }
  const flat = facets();
  assert.equal(vertices(flat), 4);
  assert.equal(compileMesh(flat).manifest.pages[0].vertices, 6);
  for (const index of [0, 3, 6, 9, 10, 11]) {
    const mesh = facets();
    for (let i = 3; i < 6; i++) mesh.vertices[i * 12 + index] += 0.127;
    assert.equal(vertices(mesh), 6);
  }
  const tangents = Float32Array.from({ length: 24 }, (_, i) =>
    i % 4 === 3 ? (i >= 12 ? -1 : 1) : 0,
  );
  const vertexAlpha = Float32Array.from([1, 1, 1, 0.95, 0.95, 0.95]);
  assert.equal(vertices(Object.assign(facets(), { tangents })), 6);
  assert.equal(vertices(Object.assign(facets(), { vertexAlpha })), 6);
  for (const weldNormalDegrees of [-1, 6, Infinity, NaN]) {
    assert.throws(() => compileMesh(flat, { weldNormalDegrees }), RangeError);
  }
});
