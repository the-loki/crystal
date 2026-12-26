import assert from "node:assert/strict";
import { test } from "node:test";
import { terrainSource } from "@crystal/streaming";

test("Terrain pages share world coordinates, normals and UVs across borders and include skirts", async () => {
  const source = terrainSource({
    center: [10, 20],
    size: 8,
    segments: 2,
    skirt: 3,
    maxDepth: 1,
    rootError: 2,
    height: (x, z) => x + 2 * z,
    color: (_x, y) => [0.25, y / 100, 0.5],
  });
  const { root, initial } = source;
  assert.equal(initial.vertices.length, 17 * 12);
  assert.equal(initial.indices.length, 6 * (4 + 8));
  assert.equal(root.bytes, initial.vertices.byteLength + initial.indices.byteLength);
  assert.deepEqual([...initial.vertices.slice(0, 3)], [6, 38, 16]);
  assert.deepEqual([...initial.vertices.slice(6, 9)], [0, 0, 0.25]);
  assert.deepEqual([...initial.vertices.slice(9 * 12, 9 * 12 + 3)], [6, 35, 16]);
  const normal = initial.vertices.slice(3, 6);
  assert.ok(Math.abs(normal[1] - 1 / Math.sqrt(6)) < 1e-6);
  const [nw, ne] = root.children();
  assert.equal(nw.error, 1);
  assert.equal(nw.children().length, 0);
  const signal = new AbortController().signal;
  const west = await source.load(nw, signal);
  const east = await source.load(ne, signal);
  for (let row = 0; row < 3; row++) {
    const left = 12 * (row * 3 + 2);
    const right = 12 * row * 3;
    assert.deepEqual(west.vertices.slice(left, left + 12), east.vertices.slice(right, right + 12));
  }
});
