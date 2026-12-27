import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { camera, multiply, transform, type Vec3 } from "@crystal/geometry";
import { viewpoint } from "../camera.ts";
import { airframe } from "../flight/attitude.ts";
import { initial } from "../flight/state.ts";
import { landscape } from "../flight/terrain.ts";
import { trainAt } from "../rail/traffic.ts";
import { convoy, gauge, prism } from "../survey/fieldwork.ts";
import { bearing, itinerary, stand } from "../survey/route.ts";
import { start } from "../survey/state.ts";
import { enter } from "../survey/trials.ts";

const aspects = [
  9 / 21,
  9 / 19,
  9 / 16,
  9 / 14,
  3 / 4,
  1,
  4 / 3,
  3 / 2,
  16 / 10,
  16 / 9,
  21 / 9,
  32 / 9,
];
function craftEdges(matrix: Float32Array) {
  const points: Vec3[] = [
    [-6, 0.8, -2],
    [6, 0.8, -2],
    [-6, -0.32, 0.54],
    [6, -0.32, 0.54],
    [0, 0.22, 5.6],
    [0, 0.2, -4.6],
    [-1.64, -1.91, -2.4],
    [1.64, -1.91, -2.4],
    [0, 1.83, -3.6],
  ];
  return points.map(([x, y, z]) => {
    const at = (row: number) =>
      matrix[row] * x + matrix[row + 4] * y + matrix[row + 8] * z + matrix[row + 12];
    const w = at(3);
    assert.ok(w > 0);
    return [at(0) / w, at(1) / w];
  });
}
const create = () => start(new Game().world.create(), [], stand);
const f = initial(0, 2, true);
test("The opening shot and takeoff stay in frame from tall touch displays to ultrawide windows", () => {
  const s = create();
  for (const aspect of aspects) {
    for (let i = 0; i < 228; i += 2) {
      s.phase = i > 0 ? "flight" : "dock";
      s.elapsed = i;
      s.age = i;
      const shot = viewpoint(
        s,
        { ...f, speed: Math.min(310, i * 1.6), pitch: 0.12 * Math.sin(i / 93) },
        stand,
        aspect,
      );
      const clip = multiply(camera(shot).viewProjection, transform(stand, airframe(0, 0, 0)));
      for (const [x, y] of craftEdges(clip))
        assert.ok(Math.abs(x) < 0.967 && Math.abs(y) < 0.964, `${aspect} at ${i}, ${x} ${y}`);
    }
  }
});
test("Both chase distances keep the wing tips visible through banked climbs and camera orbits", () => {
  const s = create();
  s.phase = "flight";
  s.age = s.elapsed = 1100;
  for (const aspect of aspects)
    for (const mode of [0, 1])
      for (let i = 0; i < 200; i++) {
        s.camera = mode;
        s.look = { yaw: Math.sin(i * 1.7) * 3.14, pitch: Math.sin(i * 1.5) * 0.81 };
        const h = i * 0.1,
          pitch = 0.66 * Math.sin(i * 0.08),
          bank = Math.sin(i * 0.72);
        const shot = viewpoint(
          s,
          { ...f, speed: (i * 7) % 310, heading: h, pitch, bank },
          stand,
          aspect,
        );
        const clip = multiply(
          camera(shot).viewProjection,
          transform(stand, airframe(h, pitch, bank)),
        );
        for (const [x, y] of craftEdges(clip))
          assert.ok(
            Math.max(Math.abs(x), Math.abs(y)) < 0.98,
            `${aspect} mode ${mode} at ${i}, ${x} ${y}`,
          );
      }
});
test("A solid wall and a rising slope shorten the boom, an overhang does not block a low pass", () => {
  const land = landscape(new Game().world, {
    heightAt: (_, z) => (z < -9 ? -z - 6 : 0),
    colliders: [
      { center: [0, 9, 12], size: [15, 14, 0.1], yaw: Math.PI / 5 },
      { center: [0, 12, 2], size: [22, 1, 7] },
    ],
  });
  const at: Vec3 = [0, 6, 0];
  const front = land.sight(at, [0, 6, 19]),
    back = land.sight(at, [0, 6, -18]);
  assert.ok(front > 10 / 19 && front < 12 / 19);
  assert.ok(back > 10 / 18 && back < 12 / 18);
  assert.equal(land.sight(at, [0, 6, 8]), 1);
  const s = create();
  s.phase = "roam";
  const shot = viewpoint(s, f, at, 16 / 9, land.sight);
  assert.ok(shot.position[2] < 12);
  land.dispose();
});
test("Each linked station has its own moving instrument shot with a stable focal point", () => {
  const s = create();
  s.phase = "link";
  for (const [i, task] of itinerary.entries()) {
    s.leg = i;
    const path = new Set<string>();
    for (const aspect of [9 / 16, 16 / 9, 32 / 9]) {
      for (let tick = 0; tick < 147; tick += 6) {
        s.age = tick;
        const shot = viewpoint(s, f, task.target, aspect);
        path.add(shot.position.join(","));
        const clip = multiply(camera(shot).viewProjection, transform(task.target));
        const x = clip[12] / clip[15],
          y = clip[13] / clip[15];
        assert.ok(
          clip[15] > 0 && Math.max(Math.abs(x), Math.abs(y)) < 0.92,
          `${task.key} on frame ${tick} at ${aspect}, ${x} ${y}`,
        );
      }
    }
    assert.ok(path.size >= 25, task.key);
  }
});

test("The totality shot tracks the sun, then holds its position behind the report", () => {
  const s = create();
  s.phase = "totality";
  s.age = 420;
  const mid = viewpoint(s, f, stand, 16 / 9);
  assert.equal(mid.transit, 0.5);
  assert.ok(Math.hypot(mid.position[0] - 1104, mid.position[1] - 356, mid.position[2] + 7950) < 2);
  s.age = 840;
  const end = viewpoint(s, f, stand, 16 / 9);
  s.phase = "report";
  s.age = 0;
  assert.deepEqual(viewpoint(s, f, stand, 16 / 9), end);
});

test("The inspection camera keeps the moored hull in frame while the pilot steers tangentially", () => {
  const s = create();
  s.phase = "roam";
  s.age = 800;
  s.director = true;
  s.journal.selected = 0;
  s.journal.stage = "hold";
  s.scanning = true;
  for (const aspect of aspects) {
    for (let i = 0; i < 38; i++) {
      const a = (Math.PI * i) / 37;
      const p: Vec3 = [-1024 + 500 * Math.sin(a), 405, 2680 + 500 * Math.cos(a)];
      const h = Math.PI / 2 - a;
      const v = { ...f, heading: h, bank: -0.27, speed: 136 };
      const shot = viewpoint(s, v, p, aspect);
      const m = camera(shot).viewProjection;
      const center = (r: number) => m[r] * -1024 + m[r + 4] * 376 + m[r + 8] * 2680 + m[r + 12];
      const scale = center(3);
      assert.ok(scale > 436 && Math.abs(center(0) / scale) < 0.45);
      const y = center(1) / scale;
      assert.ok(y > 0.04 && y < 0.62);
      const clip = multiply(m, transform(p, airframe(h, 0, v.bank)));
      for (const [x, y] of craftEdges(clip)) assert.ok(Math.abs(x) < 0.965 && Math.abs(y) < 0.91);
    }
  }
  s.camera = 2;
  const onboard = viewpoint(s, { ...f, heading: Math.PI / 2 }, [-1024, 405, 3180], 16 / 9);
  assert.ok(onboard.hide && onboard.target[0] > -990);
});
test("The east landing view shows the deck below the vehicle and releases it after takeoff", () => {
  const s = create();
  s.phase = "roam";
  s.journal.selected = 2;
  s.journal.stage = "hold";
  const view = (y: number) => viewpoint(s, f, [8224, y, -2016], 16 / 9);
  assert.ok(view(148).position[1] - 148 > 16);
  assert.ok(view(262).position[1] - 262 < 9);
});
test("A new job on the east deck does not change the view until the aircraft actually lifts", () => {
  const s = create();
  s.phase = "roam";
  s.journal.selected = 2;
  s.journal.stage = "hold";
  const at: Vec3 = [8224, 104, -2016];
  const first = viewpoint(s, f, at, 16 / 9);
  s.journal.selected = 1;
  s.journal.stage = "departure";
  const next = viewpoint(s, f, at, 16 / 9);
  assert.deepEqual(first, next);
});

test("The survey optics frame a moving car and every exposure from the pilot's actual heading", () => {
  const s = create();
  s.phase = "roam";
  for (const task of [convoy, prism]) {
    enter(s.journal, task.id, stand);
    s.journal.stage = "hold";
    for (const value of task.id === "prism" ? gauge : [6, 45, 166, 301]) {
      const [east, alt, south] = task.approach;
      const p: Vec3 = [east, task.id === "prism" ? value : alt, south];
      const subject = task.id === "prism" ? prism.position : trainAt(value, 12).position;
      s.journal.subject = subject;
      const heading = bearing(p, subject);
      const v = { ...f, heading };
      for (const aspect of aspects) {
        const shot = viewpoint(s, v, p, aspect);
        const m = camera(shot).viewProjection;
        const [a, b, c] = subject;
        const center = (r: number) => m[r] * a + m[r + 4] * b + m[r + 8] * c + m[r + 12];
        const y = center(1) / center(3);
        assert.ok(y > 0.025 && y < 0.6, JSON.stringify({ y, aspect, task: task.id, value }));
        const clip = multiply(m, transform(p, airframe(heading, 0, 0)));
        for (const [x, y] of craftEdges(clip))
          assert.ok(
            Math.abs(x) < 0.972 && Math.abs(y) < 0.91,
            JSON.stringify({ x, y, aspect, value }),
          );
        if (task.id === "convoy" && aspect > 1.65) assert.ok(shot.fovY < 0.54);
      }
    }
  }
});
