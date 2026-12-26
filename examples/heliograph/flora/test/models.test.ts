import assert from "node:assert/strict";
import { test } from "node:test";
import { model } from "../model.ts";

for (const kind of ["palm", "acacia", "juniper", "brush", "agave", "reed", "grass"] as const) {
  test(`${kind} preserves a rooted silhouette with successively cheaper levels`, () => {
    let previous = Infinity;
    for (const level of [0, 1, 2, 3] as const) {
      const data = model(kind, level);
      const { vertices: v, indices: i } = data;
      assert.equal(v.length % 12, 0);
      assert.ok(v.every(Number.isFinite) && i.every((x) => x < v.length / 12));
      let bottom = Infinity,
        top = -Infinity;
      for (let j = 0; j < v.length; j += 12) {
        bottom = Math.min(bottom, v[j + 1]);
        top = Math.max(top, v[j + 1]);
        assert.ok(Math.abs(Math.hypot(v[j + 3], v[j + 4], v[j + 5]) - 1) < 1e-4);
      }
      assert.ok(bottom <= 0 && top > 0.42 && top < 2.4, JSON.stringify([bottom, top, kind, level]));
      const cost = i.length / 3;
      assert.ok(
        cost > 0 && cost <= previous && cost <= [7200, 1024, 178, 60][level],
        JSON.stringify([kind, level, cost]),
      );
      previous = cost;
    }
  });
}

test("old wood, broad leaves and flowering rosettes have distinct near and middle-distance silhouettes", () => {
  for (const kind of ["palm", "juniper", "acacia", "agave"] as const) {
    for (const level of [0, 1] as const) {
      const standard = model(kind, level),
        other = model(kind, level, true);
      assert.ok(standard.vertices.length !== other.vertices.length, kind);
      if (kind === "agave") {
        const top = (v: Float32Array) => Math.max(...v.filter((_, j) => j % 12 === 1));
        assert.ok(top(standard.vertices) < 1.42 && top(other.vertices) > 1.92);
      }
    }
  }
});

test("aged junipers keep their asymmetrical bleached spur and flowering agaves keep a stalk in flight", () => {
  for (const level of [2, 3] as const) {
    for (const kind of ["juniper", "agave"] as const) {
      const { vertices: v } = model(kind, level, true);
      const tall = kind === "agave" ? 1.87 : 1.09;
      assert.ok(
        v.some(
          (h, j) =>
            j % 12 === 1 && h > tall && Math.round(10 * v[j + 10]) === (kind === "agave" ? 7 : 1),
        ),
        kind,
      );
    }
  }
});
