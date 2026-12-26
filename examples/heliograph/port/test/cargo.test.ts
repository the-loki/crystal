import assert from "node:assert/strict";
import { test } from "node:test";
import { createPort, portSite } from "../index.ts";
import { recorder } from "./site.ts";

test("the quay gantry leaves its load on a level twist-lock spreader throughout the hoist cycle", () => {
  const render = recorder(),
    port = createPort(render, () => 512);
  function lift(time: number) {
    const parts = port
      .update(portSite, time, 0, portSite, 0)
      .flatMap((r) => r.instances)
      .filter(
        (row) =>
          row.motionId !== undefined &&
          row.model[12] > portSite[0] + 28 &&
          Math.abs(row.model[14] - portSite[2] + 47.5) < 0.014,
      );
    assert.ok(parts.length >= 4);
    const scale = parts.find(({ model: m }) => m[5] > 1.01);
    const [load, spreader, bridge] = parts
      .filter((r) => r !== scale)
      .map(({ model }) => model.slice())
      .sort((a, b) => a[13] - b[13]);
    assert.ok(scale && load && spreader && bridge);
    assert.ok(load[13] >= portSite[1] - 0.132 && Math.abs(spreader[13] - load[13] - 2.591) < 0.002);
    assert.ok(Math.abs(load[12] - spreader[12]) < 0.001 && Math.abs(load[12] - bridge[12]) < 0.001);
    assert.ok(Math.abs(scale.model[13] + scale.model[5] - bridge[13]) < 0.008);
    assert.ok(Math.abs(scale.model[13] - spreader[13] - 0.548) < 0.008);
    return load;
  }
  const start = lift(0),
    travel = lift(12),
    end = lift(24);
  assert.ok(travel[13] - start[13] > 6 && travel[13] - end[13] > 6);
  assert.ok(end[12] - start[12] > 14);
  for (let t = 0; t < 48; t += 0.25) {
    const pose = lift(t);
    if (pose[12] > start[12] + 0.21 && pose[12] < end[12] - 0.21)
      assert.ok(pose[13] > portSite[1] + 5.9);
  }
  assert.deepEqual(lift(48), start);
  assert.deepEqual(lift(12), travel);
  port.destroy();
});

test("stacked freight stays clear of the gantry tracks, spreader run and other stacks", async () => {
  const { freight } = await import("../freight.ts");
  const {
    gantry: [x, z],
  } = await import("../crane.ts");
  const lots = freight.flatMap(([x, z, n]) =>
    Array.from({ length: n }, (_, i) => [x + i * 2.763, z]),
  );
  for (const [i, [u, v]] of lots.entries()) {
    const nearTrack = Math.abs(v - z) < 21.7 && Math.abs(Math.abs(u - x) - 15.58) < 2.31;
    const underLoad = Math.abs(v - z) < 6.35 && Math.abs(u - x) < 12.341;
    assert.ok(!nearTrack && !underLoad, `conflict at ${u} ${v}`);
    for (const [a, b] of lots.slice(i + 1))
      assert.ok(Math.abs(a - u) > 2.467 || Math.abs(b - v) > 6.172);
  }
});

test("the container stacks and crane carriage have static bodies and an open lateral passage", async () => {
  const { freight } = await import("../freight.ts");
  const {
    gantry: [x, z],
  } = await import("../crane.ts");
  const { portColliders } = await import("../index.ts");
  const bodies = portColliders();
  const hit = (x: number, y: number, z: number) =>
    bodies.some(
      ({ center, size }) =>
        Math.abs(center[0] - portSite[0] - x) < size[0] / 2 &&
        Math.abs(center[1] - portSite[1] - y) < size[1] / 2 &&
        Math.abs(center[2] - portSite[2] - z) < size[2] / 2,
    );
  for (const [x, z, n, k] of freight) {
    assert.ok(hit(x, 1, z) && hit(x + (n - 1) * 2.763, k * 2.591 - 0.39, z));
  }
  for (const side of [-1, 1]) {
    assert.ok(hit(x + 15.58 * side, 6.53, z + 5.46));
    assert.ok(hit(x + 2.67 * side, 15.76, z + 3.16));
    assert.ok(!hit(x + 7.13 * side, 6.51, z));
  }
});
