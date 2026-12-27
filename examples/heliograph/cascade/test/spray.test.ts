import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/renderer";
import { cliffs } from "../falls.ts";
import { backwash, spindrift } from "../spray.ts";

const eye: Vec3 = [-10864, 114, 7885];

test("released spray advances down the face without history or new poses on a seek", () => {
  const draw = spindrift(cliffs[0]);
  const rows = draw(eye, 12);
  assert.ok(rows.length > 50 && rows.length <= 250);
  const ids = rows.map((i) => i.motionId);
  const poses = rows.map((i) => i.model.slice());
  assert.equal(new Set(ids).size, rows.length);
  const later = draw(eye, 12 + 1 / 60);
  let falling = 0;
  for (const row of later) {
    const j = ids.indexOf(row.motionId);
    if (j < 0) continue;
    if (row.model[13] < poses[j][13]) falling++;
  }
  assert.ok(falling > rows.length * 0.94);
  assert.deepEqual(
    draw(eye, 12).map((i) => i.model),
    poses,
  );
  assert.equal(draw([100, 50, 100], 12).length, 0);
});

test("detached droplets have finite camera-facing quads and clear the gorge banks", () => {
  const site = cliffs[0];
  const draw = spindrift(site);
  for (let t = 0; t < 22; t += 0.223) {
    for (const row of draw(eye, t)) {
      const m = row.model;
      assert.ok(m.every(Number.isFinite));
      assert.ok(m[13] >= 0 && m[13] <= 330);
      const facing = [eye[0] - m[12], eye[1] - m[13], eye[2] - m[14]];
      const d = Math.hypot(...facing);
      const facingCos = (m[4] * facing[0] + m[5] * facing[1] + m[6] * facing[2]) / d;
      assert.ok(facingCos > 0.999);
      const tilt = Math.abs(m[0] * m[8] + m[1] * m[9] + m[2] * m[10]);
      assert.ok(tilt < 0.001);
      assert.ok(Math.hypot(m[12] - site.x, m[14] - site.z) < 94);
    }
  }
});

test("the plunge pool combines a low ballistic burst with slowly rising vapor", () => {
  const emit = backwash(cliffs[0]);
  const r = emit(eye, 12);
  const ids = r.map((i) => i.motionId);
  const before = r.map((i) => i.model[13]);
  const next = emit(eye, 12 + 1 / 60);
  let up = 0,
    down = 0,
    vapor = 0,
    slow = 0;
  for (const item of next) {
    const i = ids.indexOf(item.motionId);
    if (i < 0) continue;
    const v = (item.model[13] - before[i]) * 60;
    if (item.emissive === 2) {
      if (v > 0 && v < 6) slow++;
      assert.ok(item.model[13] < 32);
      vapor++;
    } else {
      if (v > 0) up++;
      if (v < 0) down++;
      assert.ok(item.model[13] < 9);
    }
  }
  assert.ok(up > 9 && down > 9 && vapor >= 15 && slow >= vapor * 0.84);
  assert.ok(next.length < 146);
  assert.deepEqual(
    emit(eye, 12).map((i) => i.model[13]),
    before,
  );
  assert.equal(emit([15000, 1300, 14350], 19).length, 0);
});

test("mist cannot fill the screen repeatedly when flying through a plume", () => {
  const eye: Vec3 = [-10817.5, 5, 7875.9];
  const emit = backwash(cliffs[0]);
  for (let j = 0; j < 234; j++) {
    let cost = 0;
    for (const { model: m } of emit(eye, 18 + j / 60)) {
      const r = Math.hypot(m[12] - eye[0], m[13] - eye[1], m[14] - eye[2]);
      const width = Math.hypot(m[0], m[1], m[2]) / r;
      const height = Math.hypot(m[8], m[9], m[10]) / r;
      cost += Math.min(1, width * 0.75) * Math.min(1, height * 1.333);
    }
    assert.ok(cost < 10.5, `Overlapping spray area: ${cost}`);
  }
});
