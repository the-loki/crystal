import assert from "node:assert/strict";
import { test } from "node:test";
import { createPort, portColliders, portSite } from "../index.ts";
import { points, recorder } from "./site.ts";

const [x, y, z] = portSite;
test("both doors withdraw without moving through the ship and close after departure", () => {
  const render = recorder(),
    port = createPort(render, () => 512);
  function doors(craftZ: number, active = 0) {
    const batches = port.update(portSite, 4, active, [x, y + 4, z + craftZ], 0);
    const leaves = batches.find(
      (b) =>
        b.instances.length === 4 &&
        b.instances.every(
          ({ motionId, model: m }) =>
            motionId !== undefined && m[14] - z >= 29 && m[14] - z < 81 && Math.abs(m[12] - x) < 23,
        ),
    );
    assert.ok(leaves);
    const faces = leaves.instances.map(({ model }) => model.slice());
    for (const depth of [32, 76]) {
      const [west, east] = faces
        .filter((m) => Math.abs(m[14] - z - depth) < 3)
        .sort((a, b) => a[12] - b[12]);
      assert.ok(west && east && Math.abs(west[12] + east[12] - 2 * x) < 0.002);
      if (Math.abs(craftZ - depth) < 37) assert.ok(east[12] - x > 18.6);
    }
    return faces;
  }
  const parked = doors(54),
    far = doors(-242);
  assert.ok(far.every((m) => Math.abs(m[12] - x) < 7.9));
  assert.deepEqual(doors(-242, 1), parked);
  assert.deepEqual(doors(54), parked);
  for (let u = -16; u < 124; u += 3) doors(u);
  port.destroy();
});

test("the central hangar passage is flyable, with a collision ceiling and supported side walls", () => {
  const render = recorder(),
    port = createPort(render, () => 512);
  const batches = port.update(portSite, 7, 1, [x, y + 6, z + 54], 0);
  let ceiling = Infinity,
    floor = -Infinity;
  points(batches, render.meshes, portSite, (u, v, w) => {
    if (w < 26 || w > 81 || Math.abs(u) > 10.6) return;
    if (v < 0.11) floor = Math.max(floor, v);
    else ceiling = Math.min(ceiling, v);
  });
  assert.ok(ceiling > 11.3 && ceiling < 19);
  assert.ok(floor < 0.08);
  const boxes = portColliders();
  const occupied = (u: number, v: number, w: number) =>
    boxes.some(
      ({ center, size }) =>
        Math.abs(u + x - center[0]) < size[0] / 2 &&
        Math.abs(v + y - center[1]) < size[1] / 2 &&
        Math.abs(w + z - center[2]) < size[2] / 2,
    );
  for (let w = 19; w < 85; w += 1)
    for (const u of [-10, 0, 10]) for (const h of [1.26, 6, 11]) assert.ok(!occupied(u, h, w));
  assert.ok(occupied(0, 20.77, 54));
  for (const u of [-26, 26]) assert.ok(occupied(u, 5.5, 51));
  port.destroy();
});

test("scan command raises a service platform beside the hangar loft without closing the centreline", () => {
  const render = recorder(),
    port = createPort(render, () => 512);
  function platform(active: number, craftZ: number) {
    const rows = port.update(portSite, 5, active, [x, y + 1.86, z + craftZ], 0);
    const car = rows
      .flatMap((r) => r.instances)
      .find(
        ({ motionId, model: m }) =>
          motionId !== undefined &&
          Math.abs(m[12] - x + 16.346) < 0.002 &&
          Math.abs(m[14] - z - 48.426) < 0.002,
      );
    assert.ok(car);
    return car.model.slice();
  }
  const lower = platform(0, -160),
    raise = platform(1, -160),
    arrive = platform(0, 46);
  assert.deepEqual(raise, arrive);
  assert.ok(raise[13] - lower[13] > 5.3 && raise[13] - y < 6.5);
  assert.deepEqual(raise.slice(0, 13), lower.slice(0, 13));
  assert.deepEqual(platform(0, -160), lower);
  port.destroy();
});

test("the sun fades, service and launch illumination increase, then far lights retire", () => {
  const port = createPort(recorder(), () => 512);
  function read(distance: number, eclipse: number) {
    port.update([x, y + distance, z], 5, 0, [x, y + 1.86, z], 0, eclipse);
    const lights = port.lights();
    assert.ok(lights.length <= 28);
    return lights.reduce((sum, lamp) => sum + lamp.intensity, 0);
  }
  assert.equal(port.lights().length, 0);
  const direct = read(30, 0),
    dark = read(30, 1),
    far = read(811, 1);
  assert.ok(direct > 50 && dark > 1.27 * direct && far > 0 && far < dark * 0.21);
  assert.equal(read(1117, 1), 0);
  assert.equal(port.lights().length, 0);
  read(8, 1);
  port.destroy();
  assert.equal(port.lights().length, 0);
});
