import assert from "node:assert/strict";
import { test } from "node:test";
import { createPort, portColliders, portSite } from "../index.ts";
import { points, recorder } from "./site.ts";

function terrain(x: number, z: number) {
  const s = 8480 - z;
  return (
    512 - 0.0016 * Math.max(0, s - 110) ** 2 + 0.001 * Math.max(0, Math.abs(x - 2048) - 94) ** 2
  );
}

export function covered(x: number, y: number, z: number) {
  return portColliders().some(({ center, size, yaw = 0 }) => {
    const a = x + portSite[0] - center[0],
      b = z + portSite[2] - center[2];
    return (
      Math.abs(a * Math.cos(yaw) - b * Math.sin(yaw)) <= 0.5 * size[0] &&
      Math.abs(b * Math.cos(yaw) + a * Math.sin(yaw)) <= 0.5 * size[2] &&
      Math.abs(y + portSite[1] - center[1]) <= 0.5 * size[1]
    );
  });
}
test("the north deck spans the falling terrain and keeps a straight flyable corridor to the lake", () => {
  const render = recorder(),
    site = createPort(render, terrain);
  const rows = site.update(portSite, 5, 1, portSite, 0.9);
  let far = 0,
    overhead = 0;
  points(rows, render.meshes, portSite, (x, y, z) => {
    if (y > -0.23 && x < 13 && x > -13) far = Math.max(far, -z);
    if (z < 3 && Math.abs(x) < 6.7 && y > 0.18) overhead++;
  });
  assert.ok(far > 169 && far < 225);
  assert.equal(overhead, 0);
  for (let z = 0; z >= -180; z -= 2)
    for (const x of [-6, 0, 6]) {
      assert.ok(covered(x, -0.169, z), `missing floor at ${x},${z}`);
      for (const y of [1.6, 4, 8, 12, 18, 35]) assert.ok(!covered(x, y, z));
    }
  site.destroy();
});

test("the west traffic tower sweeps its search radar above a protected observation room", () => {
  const render = recorder(),
    port = createPort(render, terrain);
  const head = (t: number) => {
    const rows = port.update(portSite, t, 0, portSite, 0);
    const radar = rows
      .flatMap((r) => r.instances)
      .find(
        ({ model: m, motionId }) =>
          motionId !== undefined &&
          m[12] < portSite[0] - 27 &&
          m[14] < portSite[2] - 26 &&
          m[13] > portSite[1] + 24,
      );
    assert.ok(radar);
    return radar.model.slice();
  };
  const initial = head(0),
    rotated = head(1.4);
  assert.deepEqual(initial.slice(12), rotated.slice(12));
  assert.notDeepEqual(initial, rotated);
  assert.deepEqual(initial, head(0));
  assert.ok(covered(initial[12] - portSite[0], 23, initial[14] - portSite[2]));
  port.destroy();
});
