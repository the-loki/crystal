import assert from "node:assert/strict";
import { test } from "node:test";
import { transform } from "@crystal/geometry";
import { Kit } from "../kit.ts";
import { objective, observatory } from "../optics.ts";
import { stern } from "../stern.ts";

test("The forward canopy carries its metal trim in a single symmetric gasket", () => {
  const kit = new Kit("body");
  observatory(kit);
  const side = [new Set<string>(), new Set<string>()];
  const finishes = new Set<number>();
  for (const { kind, data } of kit.build()) {
    if (kind !== "alloy" && kind !== "graphite") continue;
    const v = data.vertices;
    for (let i = 0; i < v.length; i += 12) {
      const [x, y, z] = v.subarray(i, i + 3);
      if (Math.abs(x) < 0.76 || z < 4.17 || z > 4.24) continue;
      finishes.add(v[i + 8]);
      const key = [Math.abs(x), y, z, v[i + 8]].join();
      side[Number(x > 0)].add(key);
    }
  }
  assert.ok(side[0].size > 4);
  assert.equal(finishes.size, 2);
  assert.deepEqual(side[0], side[1]);
});

test("Objective lenses rise clear of their stops and return into the socket", () => {
  const kit = new Kit("scanner");
  objective(kit, transform([0, 0, 0], [0, 0, 0], 0.165));
  const lights = [...kit.build()].find(({ kind }) => kind === "light");
  assert.ok(lights);
  const v = lights.data.vertices;
  const height = [];
  for (let i = 1; i < v.length; i += 12) height.push(v[i] - 0.081 * 0.165);
  assert.ok(Math.min(...height) < 0);
  assert.ok(Math.max(...height) > 0.003);
});

test("Stern signal lenses sit inside the carrier ends", () => {
  const kit = new Kit("side");
  stern(kit);
  const lights = [...kit.build()].find(({ kind }) => kind === "light");
  assert.ok(lights);
  const v = lights.data.vertices;
  for (let i = 0; i < v.length; i += 12) assert.ok(v[i] > 0.08 && v[i] < 0.57);
});
