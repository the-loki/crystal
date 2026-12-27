import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import { initial } from "../../flight/state.ts";
import { mount, readout } from "../state.ts";

const eye: Vec3 = [1024, 260, -1792];
const flight = initial(0, 300, true);

test("A suspended camera station faces north, turns clockwise and follows pitch and roll", () => {
  const north = mount(eye, flight);
  assert.deepEqual(transformPoint(north, [0, 0, 0]), eye);
  const aim = transformPoint(north, [0, 0, -1]);
  assert.ok(aim[2] < eye[2] - 0.99 && Math.abs(aim[0] - eye[0]) < 1e-6);
  const east = mount(eye, { ...flight, heading: Math.PI / 2, pitch: 0.71 });
  const climb = transformPoint(east, [0, 0, -1]);
  assert.ok(climb[0] > eye[0] + 0.7 && climb[1] > eye[1] + 0.58);
  const bank = mount(eye, { ...flight, bank: 0.89 });
  assert.ok(transformPoint(bank, [1, 0, 0])[1] < eye[1] - 0.4);
  for (const side of [-1, 1]) {
    const pose = mount(eye, { ...flight, heading: side * Math.PI, bank: 0.96, pitch: 0.75 });
    const next = mount(eye, {
      ...flight,
      heading: -side * (Math.PI - 1e-6),
      bank: 0.96,
      pitch: 0.75,
    });
    assert.ok(pose.every((n, i) => Math.abs(n - next[i]) < 0.00001));
  }
});

test("Instruments report HUD units, true slant range and shortest signed course over north", () => {
  const target: Vec3 = [1028, 272, -1795];
  const a = readout(eye, { ...flight, speed: 276.5, heading: -0.023, clearance: 12.72 }, target);
  assert.equal(a.heading, 359);
  assert.equal(a.speed, 995);
  assert.equal(a.agl, 13);
  assert.equal(a.range, 13);
  assert.ok(Math.abs(a.course - Math.atan2(4, 3) - 0.023) < 1e-6);
  assert.equal(a.alert, true);
  const b = readout(eye, { ...flight, heading: -0.001 });
  assert.equal(b.heading, 0);
  assert.equal(b.range, -1);
  assert.equal(b.course, 0);
  assert.equal(b.alert, false);
  assert.equal(readout(eye, flight, eye).range, 0);
});

test("Optics retain physical size over the entire basin including the low apron", () => {
  const far: Vec3 = [13912, 608, -9973];
  const state = { ...flight, clearance: 240, pitch: 0.125, bank: 0.81 };
  const a = mount([0, 608, 0], state),
    b = mount(far, state);
  assert.deepEqual(a.subarray(0, 12), b.subarray(0, 12));
  assert.deepEqual(transformPoint(b, [0, 0, 0]), far);
  const apron = mount(far, { ...state, clearance: 1.85 });
  assert.deepEqual(apron.subarray(0, 12), a.subarray(0, 12));
});

test("A waypoint vertically above the airframe does not pull its horizontal guidance toward north", () => {
  const aircraft = { ...flight, heading: 1.87 };
  const nav = readout(eye, aircraft, [eye[0], eye[1] + 22, eye[2]]);
  assert.equal(nav.range, 22);
  assert.equal(nav.course, 0);
});
