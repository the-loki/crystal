import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { initial } from "../../flight/state.ts";
import { contracts, enter, logbook, resetPass, sampleTrial } from "../trials.ts";

test("An inspection needs a real arc beside the carrier, drifting across the azimuth seam or reversing alone cannot score", () => {
  const book = logbook();
  enter(book, "leviathan", [0, 0, 0]);
  const craft = initial(0, 14, false);
  const at = (index: number, r = 498, y = 406): Vec3 => [
    -1024 + r * Math.cos(index / 100),
    y,
    2680 + r * Math.sin(index / 100),
  ];
  const walk = (i: number, j: number, r = 490, y = 406) => {
    let completed = false;
    const d = i < j ? 1 : -1;
    for (let step = i; step !== j; step += d) {
      if (sampleTrial(book, craft, at(step, r, y), at(step + d, r, y), false)) completed = true;
    }
    return completed;
  };
  assert.equal(walk(0, 12), false);
  assert.equal(walk(12, -12), false);
  assert.equal(walk(-12, 0), false);
  assert.ok(book.progress < 0.001);
  assert.equal(walk(0, 359, 720), false);
  assert.equal(walk(0, 359, 500, 514), false);
  assert.equal(walk(0, 126), false);
  assert.ok(book.progress > 0.36 && book.progress < 0.42);
  resetPass(book);
  assert.equal(walk(125, 181), false);
  assert.equal(walk(181, 471), true);
  assert.equal(walk(471, 783), false);
  assert.ok(book.seals[0]);
});
test("A fast passage through the portal is swept and requires both entry and exit, in either direction", () => {
  for (const dir of [-1, 1]) {
    const a = initial(0, 50, false);
    const b = logbook();
    enter(b, "windgate", [-2456, 380, -4100]);
    const gate = (speed: number, x: number, y: number) => {
      a.speed = speed;
      let won = false;
      const at = (j: number): Vec3 => [-2456 + x, y, -4416 + j * dir];
      for (let j = -193; j <= 194; j += 5)
        if (sampleTrial(b, a, at(j), at(j + 5), false)) won = true;
      return won;
    };
    for (const row of [
      [151, 0, 378],
      [256, 43, 378],
      [220, 41, 404],
    ] as const)
      assert.equal(gate(row[0], row[1], row[2]), false);
    assert.equal(gate(189, 40, 366), true);
    assert.equal(b.seals[1], true);
  }
});
test("The east helipad verifies touchdown and two consecutive seconds of station keeping", () => {
  const b = logbook();
  const at: Vec3 = [8224, 103.86, -2016];
  enter(b, "eastport", at);
  const a = initial(0, 2, false);
  const tick = () => sampleTrial(b, a, at, at, false);
  for (let i = 0; i < 160; i++) assert.equal(tick(), false);
  a.grounded = true;
  for (let i = 0; i < 119; i++) assert.equal(tick(), false);
  a.crashed = true;
  assert.equal(tick(), false);
  a.crashed = false;
  for (let i = 0; i < 119; i++) assert.equal(tick(), false);
  assert.equal(tick(), true);
  assert.equal(tick(), false);
  assert.equal(b.seals[2], true);
  enter(b, "beacon", at);
  assert.equal(b.progress, 0);
  assert.equal(b.seals[2], true);
});
test("Holding a sample at the beacon requires a valid range, altitude, and low airspeed", () => {
  const b = logbook();
  const at: Vec3 = [5872, 149, 7474];
  const a = initial(0, 30, false);
  enter(b, "beacon", at);
  const tick = (pos = at, on = true) => sampleTrial(b, a, pos, pos, on);
  for (const pos of [
    [5872, 151, 7538],
    [5872, 232, 7474],
    [5872, 154, 7321],
  ] as Vec3[]) {
    for (let i = 0; i < 310; i++) assert.equal(tick(pos), false);
  }
  a.speed = 71;
  for (let i = 0; i < 240; i++) assert.equal(tick(), false);
  a.speed = 21;
  for (let i = 0; i < 240; i++) assert.equal(tick(at, false), false);
  for (let i = 0; i < 179; i++) assert.equal(tick(), false);
  assert.equal(tick(), true);
  assert.ok(b.seals[3]);
  assert.equal(contracts.length, b.seals.length);
});
