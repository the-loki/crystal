import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { frameCamera, project } from "../camera.ts";
import { trial } from "../combat/test/trial.ts";
import type { Encounter } from "../combat/world.ts";
import { gates } from "../temple/thresholds.ts";

function aim(s: Encounter, position: Vec3, yaw: number, pitch = 0, aspect = 16 / 9) {
  s.previousYaw = s.yaw = yaw;
  s.previousPitch = s.pitch = pitch;
  const hero = { position, time: s.tick / 60, yaw };
  return frameCamera(s, hero, aspect, 1).camera;
}

test("Rotating against approach lamps and threshold piers leaves the hero visible", async () => {
  const { s } = await trial();
  s.courtClear = s.spanClear = 0;
  s.tick = 120;
  for (const side of [-1, 1])
    for (const z of [-26, -21, -17.36, 16.4, 22.19, 27.85, 33.1]) {
      const x = side * 4.52;
      for (const pitch of [-0.69, 0, 0.53])
        for (let i = 0; i < 96; i++) {
          const yaw = (i * Math.PI) / 48;
          const cam = aim(s, [x, 0, z], yaw, pitch);
          const [px, , pz] = cam.position;
          const corridor =
            Math.abs(px) < 5.8 || Math.hypot(px, pz) < 15.85 || Math.hypot(px, pz - 54) < 19.85;
          assert.ok(corridor, JSON.stringify({ x, z, yaw, pitch, px, pz }));
          for (const y of [0, 2.08]) {
            const point = project(cam.viewProjection, [x, y, z]);
            assert.ok(
              point && point.x > 0.15 && point.x < 0.85 && point.y > 0.03 && point.y < 0.97,
              JSON.stringify({ x, z, yaw, pitch, point }),
            );
          }
        }
    }
});

test("An orbit stays in front of the seal until its bronze arms retract", async () => {
  const { s } = await trial();
  s.tick = 100;
  for (const [index, field] of [
    [1, "courtClear"],
    [2, "spanClear"],
  ] as const) {
    const z = gates[index][0],
      hero: Vec3 = [0, 0, z - 1.02];
    const closed = aim(s, hero, Math.PI);
    assert.ok(closed.position[2] < z - 0.48, JSON.stringify(closed.position));
    const feet = project(closed.viewProjection, hero);
    assert.ok(feet && feet.y < 0.96);
    s[field] = 100;
    let previous = closed.position[2];
    for (let i = 0; i <= 51; i++) {
      s.tick = 100 + i;
      const current = aim(s, hero, Math.PI).position[2];
      assert.ok(
        current >= previous - 1e-6 && current - previous < 0.45,
        JSON.stringify({ current, previous, i }),
      );
      previous = current;
    }
    assert.ok(previous > z + 3);
  }
});

test("Facing inward from the last parapet fits both boots and the raised storm hand", async () => {
  const { s } = await trial();
  s.tick = 180;
  s.stage = "warden";
  s.courtClear = s.spanClear = 0;
  for (const angle of [0, 0.51, 1.24, Math.PI / 2, 2.32]) {
    const dx = Math.sin(angle),
      dz = Math.cos(angle);
    for (const r of [12, 15, 17, 18.3]) {
      const x = dx * r,
        z = 54 + dz * r;
      for (const aspect of [16 / 9, 9 / 19.5]) {
        const cam = aim(s, [x, 0, z], angle + Math.PI, 0, aspect);
        const [px, , pz] = cam.position;
        assert.ok(Math.hypot(px, pz - 54) < 19.88, JSON.stringify(cam.position));
        const feet = project(cam.viewProjection, [x, 0, z]);
        const fist = project(cam.viewProjection, [x - 2.41 * dx, 8.58, z - 2.41 * dz]);
        assert.ok(feet && feet.y < 0.845, JSON.stringify({ r, feet }));
        assert.ok(fist && fist.y > 0.008, JSON.stringify({ r, fist }));
      }
    }
  }
});

test("A turn behind the warden stops before his armor without affecting the locked shot", async () => {
  const { s } = await trial();
  s.tick = 180;
  s.stage = "warden";
  s.courtClear = s.spanClear = 0;
  const position: Vec3 = [0, 0, 50];
  const hero = { position, time: 3, yaw: 0 };
  const boss = { position: [0, 0, 54.8] as Vec3, time: 3, yaw: Math.PI };
  const normal = frameCamera(s, hero, 16 / 9, 1);
  const locked = frameCamera(s, hero, 16 / 9, 1, { 5: boss });
  assert.deepEqual(normal.camera.viewProjection, locked.camera.viewProjection);
  s.yaw = s.previousYaw = Math.PI;
  const reverse = frameCamera(s, hero, 16 / 9, 1, { 5: boss }).camera;
  assert.ok(reverse.position[2] < 53.45, JSON.stringify(reverse.position));
  const hidden = frameCamera(s, hero, 16 / 9, 1, { 5: { ...boss, visible: false } }).camera;
  assert.ok(hidden.position[2] > 57);
});

test("The axe side of the orbit stays in front of the warden during a windup", async () => {
  const { s } = await trial();
  s.tick = 2730;
  s.stage = "warden";
  s.courtClear = s.spanClear = 0;
  s.yaw = s.previousYaw = 2.13;
  s.pitch = s.previousPitch = -0.65;
  const hero = { position: [8.79, 0, 70.05] as Vec3, time: 45.5, yaw: 0.58 };
  const boss = {
    position: [5.09, 0, 68.8] as Vec3,
    time: 45.5,
    yaw: 1.24,
    action: "slam" as const,
    phase: 0.03,
  };
  const { position } = frameCamera(s, hero, 16 / 9, 1, { 5: boss }).camera;
  assert.ok(Math.hypot(position[0] - 8.79, position[2] - 70.05) < 2.75, JSON.stringify(position));
});

test("the court orbit clears the hovering wing across the gallery", async () => {
  const { s } = await trial();
  s.stage = "court";
  s.entered = 0;
  s.tick = 317;
  s.previousYaw = s.yaw = 2.94;
  s.previousPitch = s.pitch = -0.12;
  const hero = { position: [-1, 0, 4] as Vec3, time: 5.29, yaw: s.yaw };
  const wing = { position: [0.3, 0, 7.3] as Vec3, time: 5.29, yaw: Math.PI };
  const view = (visible: boolean) =>
    frameCamera(s, hero, 16 / 9, 1, { 3: { ...wing, visible } }).camera;
  const before = view(false);
  const {
    position: [x, y, z],
  } = view(true);
  assert.ok(Math.hypot(x - 0.3, y - 2, z - 7.3) > 1.57, JSON.stringify({ x, y, z }));
  assert.deepEqual(view(false), before);
  assert.deepEqual(view(true).position, [x, y, z]);
});

test("shield and wing close-ups avoid the knight's chest during a continuous turn", async () => {
  const { s } = await trial();
  s.stage = "court";
  s.tick = 317;
  s.entered = 0;
  for (const slot of [0, 3]) {
    for (const dist of [1.31, 2.414, 3.86, 4.4]) {
      const foe = { position: [0, 0, dist] as Vec3, time: 5.29, yaw: Math.PI };
      for (const aspect of [16 / 9, 390 / 844]) {
        for (const pitch of [-0.69, -0.12, 0.24]) {
          s.previousPitch = s.pitch = pitch;
          let last: Vec3 = [0, 0, 0];
          for (let i = 0; i <= 144; i++) {
            s.yaw = s.previousYaw = (i * Math.PI) / 72;
            const hero = { position: [0, 0, 0] as Vec3, time: 5.29, yaw: s.yaw };
            const { camera } = frameCamera(s, hero, aspect, 1, { [slot]: foe });
            const [x, y, z] = camera.position;
            const t = Math.max(0, Math.min(1, (z * dist) / (x * x + z * z)));
            const across = Math.hypot(t * x, t * z - dist);
            const height = 1.23 + t * (y - 1.23);
            const clip =
              across < (slot === 3 ? 0.815 : 0.63) &&
              height < (slot === 3 ? 2.65 : 2.2) &&
              t > 0.05;
            assert.ok(
              !clip,
              JSON.stringify({ x, y, z, slot, dist, aspect, pitch, i, across, height }),
            );
            for (const h of [0, 1.97]) {
              const mark = project(camera.viewProjection, [0, h, 0]);
              assert.ok(
                mark && mark.y > 0.014 && mark.y < 0.963 && mark.x > 0.03 && mark.x < 0.97,
                JSON.stringify({ mark, x, y, z, slot, aspect, pitch }),
              );
            }
            if (i)
              assert.ok(
                Math.hypot(x - last[0], y - last[1], z - last[2]) < 0.49,
                "sudden camera step",
              );
            last = camera.position;
          }
        }
      }
    }
  }
});

test("a reversed slam leaves room beneath the cloak for a warning and the warden meter", async () => {
  const { s } = await trial();
  s.stage = "warden";
  s.tick = 317;
  s.entered = 0;
  s.spanClear = s.courtClear = 0;
  const hero = { position: [0, 0, 54] as Vec3, time: 5.29, yaw: Math.PI };
  for (const aspect of [16 / 9, 390 / 844]) {
    for (const phase of [0.03, 0.27, 0.57, 0.72]) {
      for (const heading of [2.99, Math.PI, 3.34]) {
        s.yaw = s.previousYaw = heading;
        const boss = {
          position: [0, 0, 57.17] as Vec3,
          time: 5.29,
          yaw: Math.PI,
          phase,
          action: "slam" as const,
        };
        const { camera } = frameCamera(s, hero, aspect, 1, { 5: boss });
        const feet = project(camera.viewProjection, hero.position);
        assert.ok(feet && feet.y < 0.719, JSON.stringify({ feet, aspect, heading, phase }));
      }
    }
  }
});
