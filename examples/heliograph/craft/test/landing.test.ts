import assert from "node:assert/strict";
import { test } from "node:test";
import { Kit } from "../kit.ts";
import { skid } from "../landing.ts";

test("The runner has closed tips when it pitches into the light", () => {
  const kit = new Kit("skid");
  skid(kit);
  const shoe = [...kit.build()].find(({ kind }) => kind === "graphite");
  assert.ok(shoe);
  const { vertices: v, indices } = shoe.data;
  function vertex(i: number) {
    return v
      .subarray(i * 12, i * 12 + 3)
      .map((x) => Math.round(x * 1e5))
      .join();
  }
  const edges = new Map<string, number>();
  for (let i = 0; i < indices.length; i += 3) {
    const a = vertex(indices[i]),
      b = vertex(indices[i + 1]),
      c = vertex(indices[i + 2]);
    if (a === b || b === c || a === c) continue;
    for (const pair of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const key = pair.sort().join("/");
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  assert.ok(edges.size > 0);
  for (const [edge, count] of edges) assert.equal(count, 2, edge);
});
