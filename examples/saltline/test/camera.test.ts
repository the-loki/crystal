import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { raceCamera } from "../camera.ts";
import { chassisHeight, driver, session } from "../field.ts";
import { road, trackPosition } from "../road.ts";

function screen(m: Float32Array, [x, y, z]: Vec3) {
  const row = (i: number) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i];
  return [0.5 + (0.5 * row(0)) / row(3), 0.5 - (0.5 * row(1)) / row(3)];
}

test("the player stays within the instruments in landscape and on tall phones, even through banked bends", () => {
  for (const aspect of [16 / 9, 4 / 3, 9 / 19.5])
    for (let d = 0; d < 1840; d += 15) {
      const s = session([1], 2),
        p = driver(0);
      s.phase = "race";
      s.clock = 13;
      Object.assign(p, { distance: d, lane: 3.2, heading: road(d).yaw, speed: 58, boost: 0.56 });
      const origin = trackPosition(d, p.lane, chassisHeight);
      const camera = raceCamera(s, p, origin, aspect);
      const [x, y] = screen(camera.viewProjection, trackPosition(d - 2.12, p.lane, 0.44));
      assert.ok(Math.abs(x - 0.5) < 0.115, `offset at ${d} ${aspect}: ${x}`);
      assert.ok(y > 0.53 && y < (aspect < 1 ? 0.705 : 0.866), `rear at ${d} ${aspect}: ${y}`);
      assert.ok(camera.position[1] - origin[1] > 0.52);
    }
});
test("the launch camera pans out of the showroom and three alternate views stay finite", () => {
  const s = session([1], 2),
    p = driver(0);
  const at = trackPosition(0, 0, chassisHeight);
  const get = () => raceCamera(s, p, at, 16 / 9);
  const start = get();
  const [x] = screen(start.viewProjection, at);
  assert.ok(x > 0.63 && x < 0.82);
  s.phase = "countdown";
  assert.deepEqual(get(), start);
  s.clock = 3;
  const end = get();
  s.phase = "race";
  assert.deepEqual(get(), end);
  const eye = new Set<string>();
  for (let i = 0; i < 4; i++) {
    s.camera = i;
    const v = get();
    assert.ok(v.viewProjection.every(Number.isFinite));
    eye.add(v.position.join());
  }
  assert.equal(eye.size, 4);
  const before = get();
  s.look = [1, 0.43];
  assert.notDeepEqual(get(), before);
});

test("the finish pan looks out to sea and keeps the car to the right of the result table", () => {
  const s = session([1], 2),
    p = driver(0);
  s.phase = "finish";
  for (let i = 2; i < 12; i++) {
    s.summary = i;
    const d = 2000;
    p.distance = d;
    p.heading = road(d).yaw;
    const at = trackPosition(d, 0, chassisHeight);
    const { position, viewProjection } = raceCamera(s, p, at, 16 / 9);
    assert.ok(position[0] > at[0] + 2);
    const [x, y] = screen(viewProjection, at);
    assert.ok(x > 0.639 && x < 0.82, `${x},${y}`);
    for (const side of [-0.975, 0.975])
      for (const lead of [-2.31, 2.31]) {
        const [u] = screen(viewProjection, trackPosition(d + lead, side, 0.62));
        assert.ok(u > 0.427 && u < 0.983, `corner ${u} at ${i} seconds`);
      }
  }
});
