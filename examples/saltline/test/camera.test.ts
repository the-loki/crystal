import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { chaseView, raceCamera } from "../camera.ts";
import { chassisHeight, driver, session, spawn } from "../field.ts";
import { road, trackPosition } from "../road.ts";

function screen(m: Float32Array, [x, y, z]: Vec3) {
  const row = (i: number) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i];
  return [0.5 + (0.5 * row(0)) / row(3), 0.5 - (0.5 * row(1)) / row(3)];
}

test("the showroom orbit keeps both bumpers and the far wheel inside the crop", () => {
  const s = session([1], 2),
    p = driver(0);
  const origin = trackPosition(0, 0, chassisHeight);
  for (const aspect of [
    21 / 9,
    16 / 9,
    1.6,
    1.5,
    4 / 3,
    1.2,
    1.1,
    1,
    0.8,
    9 / 16,
    9 / 19.5,
    0.39,
  ]) {
    for (let i = 0; i < 120; i++) {
      s.clock = i * 0.3;
      const { viewProjection } = raceCamera(s, p, origin, aspect);
      for (const d of [-2.32, 2.28])
        for (const lane of [-0.965, 0.965])
          for (const h of [0.15, 0.98]) {
            const [x, y] = screen(viewProjection, trackPosition(d, lane, h));
            assert.ok(
              x > 0.045 && x < 0.955 && y > 0.12 && y < 0.86,
              `crop at ${aspect}, ${s.clock}: ${x},${y}`,
            );
          }
    }
  }
});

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

test("a display frame on the harbor bend follows the displayed chassis between physics updates", () => {
  const s = session([1], 2),
    p = driver(0);
  s.phase = "race";
  const at = spawn(994, 3);
  p.speed = 60;
  p.lane = 3;
  const target = trackPosition(994 + 48, 3, 2);
  for (s.camera = 0; s.camera < 4; s.camera++) {
    const projected = (d: number) => {
      p.distance = d;
      p.heading = road(d).yaw;
      const { camera: cam, distance } = chaseView(s, p, at, 16 / 9, 0);
      assert.ok(Math.abs(distance - 994) < 0.001);
      return screen(cam.viewProjection, target);
    };
    const [x, y] = projected(994);
    const [u, v] = projected(995);
    const pixels = Math.hypot((x - u) * 2560, (y - v) * 1440);
    assert.ok(pixels < 0.05, `camera ${s.camera} jumped ${pixels}px`);
  }
});

test("camera shake and countdown advance with sub-frame display time without mutating race state", () => {
  const s = session([1], 2),
    p = driver(0);
  s.phase = "countdown";
  s.clock = 1;
  const at = spawn(0, 0);
  const sample = (lag: number) => chaseView(s, p, at, 16 / 9, lag).camera.position[1];
  assert.ok(sample(1 / 60) < sample(1 / 120));
  assert.ok(sample(1 / 120) < sample(0));
  assert.equal(s.clock, 1);
});

test("At race speed the chase views lead the apex without dragging the bumper off center", () => {
  const s = session([1], 2),
    p = driver(0);
  s.phase = "race";
  p.speed = 59;
  for (const camera of [0, 1]) {
    s.camera = camera;
    for (const aspect of [16 / 9, 9 / 19.5]) {
      let turns = 0,
        total = 0;
      for (let d = 20; d < 1800; d += 5) {
        const track = road(d);
        if (Math.abs(track.bend) < 0.004) continue;
        p.distance = d;
        p.heading = track.yaw;
        const m = raceCamera(s, p, spawn(d, 0).position, aspect).viewProjection;
        const [x] = screen(m, trackPosition(d + 46, 0, 0.66));
        const [rear] = screen(m, trackPosition(d - 2.21, 0, 0.34));
        assert.ok(Math.abs(0.5 - rear) < 0.054);
        total += Math.abs(0.5 - x);
        turns++;
      }
      assert.ok(
        turns > 20 && total / turns < (aspect > 1 ? 0.046 : 0.105),
        `heading lag ${total / turns}`,
      );
    }
  }
});

test("Cutting boost on the brakes keeps the chase shot continuous at the same speed", () => {
  const s = session([1], 2),
    p = driver(0);
  s.phase = "race";
  s.clock = 23;
  p.distance = 520;
  p.speed = 62;
  p.heading = road(p.distance).yaw;
  const at = spawn(520, 0).position;
  for (const camera of [0, 1, 2, 3]) {
    s.camera = camera;
    const sample = (boost: number) => {
      p.boost = boost;
      const { viewProjection } = raceCamera(s, p, at, 16 / 9);
      return screen(viewProjection, trackPosition(520 + (camera === 3 ? -22 : 22), 6, 0.52));
    };
    const [x, y] = sample(1),
      [u, v] = sample(0);
    assert.ok(Math.hypot((x - u) * 2560, (y - v) * 1440) < 5, `view ${camera} snaps`);
  }
});

test("The finish pan starts in the exact racing lens in each view and clears the roof", () => {
  const s = session([1], 2),
    p = driver(0);
  p.distance = 1840;
  p.heading = road(p.distance).yaw;
  p.speed = 63;
  const at = spawn(1840, 0).position;
  for (const aspect of [16 / 9, 9 / 19.5]) {
    for (const camera of [0, 1, 2, 3]) {
      s.camera = camera;
      s.phase = "race";
      s.summary = 0;
      const before = raceCamera(s, p, at, aspect);
      s.phase = "finish";
      assert.deepEqual(raceCamera(s, p, at, aspect), before);
      for (let i = 1; i <= 96; i++) {
        s.summary = i / 48;
        const { position, viewProjection } = raceCamera(s, p, at, aspect);
        const radius = Math.hypot(position[0] - at[0], position[2] - at[2]);
        assert.ok(radius > 2.4 || position[1] - at[1] + chassisHeight > 1.18);
        assert.ok(viewProjection.every(Number.isFinite));
      }
    }
  }
});
test("The portrait result pan leaves the upper half for the timesheet and keeps the sills above the restart control", () => {
  const s = session([1], 2),
    p = driver(0);
  s.phase = "finish";
  p.distance = 2000;
  p.heading = road(2000).yaw;
  const at = spawn(2000, 0).position;
  for (const aspect of [9 / 19.5, 9 / 16, 0.76, 1]) {
    for (let i = 2; i <= 15; i++) {
      s.summary = i;
      const m = raceCamera(s, p, at, aspect).viewProjection;
      for (const d of [-2.27, -0.4, 1.4, 2.25])
        for (const x of [-0.887, 0.887])
          for (const h of [0.155, 1.15]) {
            const [u, v] = screen(m, trackPosition(2000 + d, x, h));
            assert.ok(
              u > 0.024 && u < 0.976 && v > 0.523 && v < 0.826,
              `car ${u},${v} summary ${i} at ${aspect}`,
            );
          }
    }
  }
});

test("The car stays centered through the middle of the portrait victory orbit", () => {
  const s = session([1], 2),
    p = driver(0);
  s.phase = "finish";
  p.distance = 1880;
  p.speed = 53;
  p.heading = road(1880).yaw;
  const at = spawn(1880, 0).position;
  for (let i = 0; i < 120; i++) {
    s.summary = i / 60;
    const shot = raceCamera(s, p, at, 9 / 16);
    const [x] = screen(shot.viewProjection, at);
    assert.ok(Math.abs(x - 0.5) < 0.018, `orbit drift ${x} at ${s.summary}`);
  }
});
