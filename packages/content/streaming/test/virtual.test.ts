import assert from "node:assert/strict";
import test from "node:test";
import type { MeshPage } from "@crystal/streaming";
import { buildDirectory, drawBytes, errorPixels } from "../src/virtual/table.ts";

function page(id: number, triangles: number, ...children: number[]): MeshPage {
  return {
    id,
    triangles,
    vertices: 3,
    min: [-2, 0, -1],
    max: [3, 1, 2],
    offset: 0,
    bytes: 144 + 12 * triangles,
    error: children.length ? 0.1 : 0,
    children,
  };
}
test("Indirect capacity takes the worst complete cut even if an interior page is larger than its children", () => {
  const pages = [page(0, 400, 1, 2), page(1, 800, 3, 4), page(2, 129), page(3, 12), page(4, 16)];
  const { data, meshlets, leaves } = buildDirectory(pages);
  assert.equal(data.byteLength, 5 * 48);
  assert.equal(meshlets, 9);
  assert.equal(leaves, 157);
  assert.equal(drawBytes(meshlets, 19, 1 << 20), 9 * 19 * 32);
  assert.throws(() => drawBytes(meshlets, 19, 9 * 19 * 32 - 1), RangeError);
  assert.throws(() => drawBytes(meshlets, 2 ** 52, 1 << 28), RangeError);
  const numbers = new Float32Array(data.buffer);
  assert.equal(numbers[0], -2);
  assert.equal(numbers[3], Math.fround(0.1));
  assert.equal(data[7], 0xffffffff);
  assert.equal(data[12 + 7], 0);
  assert.equal(data[48 + 7], 1);
  assert.equal(data[12 + 8], 3);
  assert.equal(data[48 + 8], 0xffffffff);
});
test("Unrepresentable GPU bounds, errors and pixel thresholds fail before emitting commands", () => {
  for (const bad of [-1, 0, Infinity, NaN, 1e-55, 1e100])
    assert.throws(() => errorPixels(bad), RangeError);
  assert.equal(errorPixels(0.25), 0.25);
  assert.throws(() => buildDirectory([{ ...page(0, 50), max: [1e50, 1, 1] }]), RangeError);
  assert.throws(
    () => buildDirectory([{ ...page(0, 5, 1, 2), error: 1e-62 }, page(1, 2), page(2, 1)]),
    RangeError,
  );
});
