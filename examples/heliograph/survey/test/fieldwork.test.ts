import assert from "node:assert/strict";
import { test } from "node:test";
import { initial } from "../../flight/state.ts";
import { trainAt } from "../../rail/traffic.ts";
import { corridor, gauge, transit } from "../fieldwork.ts";
import { instrument } from "../instrument.ts";
import { bearing } from "../route.ts";
import { contracts, enter, logbook, resetPass, sampleTrial, sensorLock } from "../trials.ts";

test("Instruments predict the same brake and vertical coasting distances the pilot actually flies", () => {
  const { f, j, task } = begin("spillway");
  f.speed = 200;
  j.entry = 1;
  const run = (m: number) => instrument(j, f, transit(task, m, 0, 56), false);
  assert.equal(run(985)?.cue, "thrust");
  const inTime = run(1180);
  assert.ok(inTime?.id === "spillway");
  assert.ok(Math.abs(inTime.stop - 1352) < 2);
  assert.equal(inTime.cue, "brake");
  assert.equal(run(1455)?.cue, "retry");
  j.entry = 0;
  assert.equal(run(900)?.cue, "retry");
  j.stage = "cruise";
  assert.equal(run(900), undefined);
  const photo = begin("prism");
  photo.j.exposures = 1;
  photo.f.climb = -36;
  const lens = instrument(photo.j, photo.f, [-10912, 109, 7882], false);
  assert.ok(lens?.id === "prism");
  assert.equal(lens.level, 95);
  assert.equal(lens.cue, "level");
  assert.equal(instrument(photo.j, photo.f, [-10912, 135, 7882], false)?.cue, "descend");
  assert.equal(instrument(photo.j, photo.f, [-10912, 70, 7882], false)?.cue, "climb");
});
test("A pilot and a remote agent can find the carriage even at the ±180 degree seam", () => {
  const { j, f, task } = begin("convoy");
  const [x, y, z] = task.approach;
  j.subject = [x + 105, y - 40, z + 400];
  f.heading = -3.08;
  const finding = instrument(j, f, task.approach, false);
  assert.ok(finding?.id === "convoy");
  assert.ok(finding.turn < 0 && finding.turn > -0.4);
  assert.equal(finding.cue, "left");
  assert.equal(instrument(j, f, task.approach, true)?.cue, "scan");
  assert.equal(instrument(j, f, [x + 700, y, z], false)?.cue, "retry");
});
function begin(id: "transect" | "spillway" | "convoy" | "prism") {
  const j = logbook();
  enter(j, id, [0, 0, 0]);
  const task = contracts[j.selected];
  j.stage = "hold";
  const f = initial(task.heading, 9, false);
  return { f, j, task };
}
test("Lake clearance, direction and a continuous pass matter at every depth gate", () => {
  const { f, j, task } = begin("transect");
  f.speed = 225;
  const at = (m: number, cross = 0, y = 77) => transit(task, m, cross, y);
  const pass = (start: number, end: number, off = 0, y = 77) => {
    for (let k = start; k < end; k += 4) sampleTrial(j, f, at(k, off, y), at(k + 4, off, y), false);
  };
  pass(0, 500);
  assert.ok(j.progress > 0.2 && j.progress < 0.7);
  pass(500, 540, 31);
  pass(540, 1000);
  assert.equal(j.progress, 0);
  pass(0, 995, 0, 93);
  assert.equal(j.progress, 0);
  f.speed = 78;
  pass(0, 995);
  assert.equal(j.progress, 0);
  f.speed = 222;
  pass(0, 500);
  sampleTrial(j, f, at(500), at(498), false);
  assert.equal(j.progress, 0);
  pass(0, 1050);
  assert.equal(j.seals[4], true);
});

test("The spillway needs a real lock transit before the stopping box can certify a hover", () => {
  const { f, j, task } = begin("spillway");
  const at = (m: number) => transit(task, m, 0, 56);
  const run = (start: number, end: number) => {
    for (let k = start; k < end; k += 4) sampleTrial(j, f, at(k), at(k + 4), false);
  };
  const hover = (m: number, n: number) => {
    f.speed = 0;
    for (let k = 0; k < n; k++) sampleTrial(j, f, at(m), at(m), false);
  };
  hover(1420, 90);
  assert.equal(j.progress, 0);
  f.speed = 200;
  run(0, 1660);
  hover(1420, 90);
  assert.equal(j.progress, 0);
  f.speed = 200;
  run(0, 1420);
  hover(1420, 59);
  assert.ok(j.progress > 0.9 && !j.seals[5]);
  hover(1420, 1);
  assert.ok(j.seals[5]);
  assert.ok(Math.abs(corridor(task, task.position).along - 1420) < 0.01);
});

test("A train lock follows the middle car of the actual timetable and drops when looking away", () => {
  const { j, f, task } = begin("convoy");
  const at = task.approach;
  for (const second of [16, 144, 303]) {
    const center = trainAt(second, 12).position;
    f.heading = bearing(at, center);
    assert.equal(sensorLock(j, f, at, false, second), true);
    assert.ok(j.subject && Math.abs(j.subject[0] - center[0]) < 0.001);
    f.heading += 0.155;
    assert.equal(sensorLock(j, f, at, false, second, false), false);
    assert.equal(sensorLock(j, f, at, false, second, true), true);
    f.heading += 0.245;
    assert.equal(sensorLock(j, f, at, false, second), false);
  }
});

test("Each waterfall exposure must be held in a different altitude band, and a reset clears it", () => {
  const { j, f, task } = begin("prism");
  for (let i = 0; i < 3; i++) {
    const at = [task.approach[0], gauge[i], task.approach[2]] as const;
    assert.ok(sensorLock(j, f, at, false, 0));
    for (let k = 0; k < 45; k++) sampleTrial(j, f, at, at, true);
    assert.equal(j.progress, (i + 1) / 3);
    assert.equal(sensorLock(j, f, at, false, 0), false);
  }
  assert.ok(j.seals[7]);
  enter(j, "convoy", task.approach);
  resetPass(j);
  assert.equal(j.progress, 0);
  assert.equal(j.subject, undefined);
});
