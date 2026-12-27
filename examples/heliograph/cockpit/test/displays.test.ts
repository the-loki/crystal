import assert from "node:assert/strict";
import { test } from "node:test";
import type { Instance } from "@crystal/renderer";
import { initial } from "../../flight/state.ts";
import { createCockpit, type Instruments } from "../index.ts";
import { workshop } from "./workshop.ts";

const cruise: Instruments = {
  eye: [0, 700, 0],
  target: [100, 700, -100],
  time: 13,
  darkness: 0,
  scan: 0.33,
  flight: {
    ...initial(-0.162, 40, true),
    speed: 265.23,
    pitch: 0.18,
    bank: -0.41,
    throttle: 0.92,
    boost: 0.386,
    gear: 0,
    hover: 0.07,
  },
};

function panel(kind: number) {
  const { renderer, materials } = workshop();
  const cock = createCockpit(renderer);
  function at(shot: Instruments): Instance {
    const row = cock.update(shot).find((b) => b.pbr && materials.get(b.pbr) === kind);
    assert.ok(row, `Missing display ${kind}`);
    const item = row.instances[0];
    assert.ok(!item.tint || item.tint.every((x) => x >= 0 && x <= 1));
    return { ...item };
  }
  return { at, destroy: cock.destroy };
}

test("Primary flight instrument tracks speed, clearance, heading and uncropped pitch and bank", () => {
  const m = panel(2410);
  try {
    const day = m.at(cruise);
    const code = day.tint;
    assert.ok(code && day.roughness && day.metallic);
    assert.equal(Math.floor(code[0] * 512), 351);
    assert.equal(code[1] * 2048, 955);
    assert.equal(code[2] * 16384, 80);
    assert.ok(Math.abs(day.roughness * 4 - 2 - 0.18) < 1e-6);
    assert.ok(Math.abs(day.metallic * 4 - 2 + 0.41) < 1e-6);
    const low = m.at({ ...cruise, darkness: 1, flight: { ...cruise.flight, clearance: 9.1 } });
    assert.ok(low.emissive && day.emissive && low.emissive < day.emissive);
    assert.ok(low.tint);
    assert.equal(low.tint[2] * 16384, 19);
  } finally {
    m.destroy();
  }
});

test("The thrust annulus follows hover, boost and gear rather than using an elapsed-time animation", () => {
  const m = panel(2411);
  try {
    const a = m.at(cruise);
    assert.deepEqual(a.tint, [0.92, 0.386, 0.07]);
    assert.equal(a.roughness, 0);
    const landing = m.at({
      ...cruise,
      time: 66,
      flight: { ...cruise.flight, hover: 0.98, gear: 0.787, boost: 0, throttle: 0.05 },
    });
    assert.deepEqual(landing.tint, [0.05, 0, 0.98]);
    assert.equal(landing.roughness, 0.787);
  } finally {
    m.destroy();
  }
});
test("The nav dial distinguishes a missing pin, an acquired fix and a scan in progress", () => {
  const m = panel(2412);
  try {
    const a = m.at(cruise);
    assert.ok(a.tint);
    assert.equal(a.tint[2] * 65536, 142);
    assert.equal(a.roughness, 0.33);
    assert.ok(Math.abs((a.tint[1] - 0.5) * Math.PI * 2 - 0.162 - Math.PI / 4) < 1e-6);
    const lock = m.at({ ...cruise, scan: 1, target: cruise.eye });
    assert.equal(lock.tint?.[2], 1 / 65536);
    assert.equal(lock.roughness, 1);
    const { target, ...free } = cruise;
    assert.ok(target);
    assert.equal(m.at(free).tint?.[2], 0);
  } finally {
    m.destroy();
  }
});

test("Gear annunciators distinguish stow, travel, lock and crash without lighting the shell", () => {
  const { renderer, materials } = workshop();
  const pit = createCockpit(renderer);
  function gear(f: number, crashed = false) {
    const rows = pit.update({ ...cruise, flight: { ...cruise.flight, gear: f, crashed } });
    for (const row of rows) {
      assert.ok(row.pbr);
      const kind = materials.get(row.pbr);
      if (kind === 2400 || kind === 2401) assert.ok(!row.instances[0].emissive);
    }
    const item = rows.find((b) => b.pbr && materials.get(b.pbr) === 2402)?.instances[0];
    assert.ok(item?.tint && item.emissive);
    return { tint: item.tint, brightness: item.emissive };
  }
  try {
    const up = gear(0),
      moving = gear(0.42),
      down = gear(1),
      fault = gear(1, true);
    assert.ok(up.brightness < down.brightness * 0.2);
    assert.ok(moving.tint[0] > moving.tint[1]);
    assert.ok(down.tint[1] > down.tint[0]);
    assert.ok(fault.tint[1] < moving.tint[1]);
  } finally {
    pit.destroy();
  }
});

test("The powered quadrant and bearing rotor keep fixed pivots across their full travel", () => {
  const m = panel(2403),
    n = panel(2404);
  const atRest = { ...cruise, scan: 0, flight: { ...cruise.flight, throttle: 0 } };
  try {
    for (const mech of [m, n]) {
      const a = mech.at(atRest).model.slice();
      const b = mech.at(cruise).model;
      assert.ok(a.some((x, i) => Math.abs(x - b[i]) > 0.24));
      assert.deepEqual(a.subarray(12), b.subarray(12));
      assert.deepEqual(mech.at({ ...atRest, time: 155.4 }).model, a);
    }
    const off = n.at({ ...cruise, scan: 0 }).model.slice();
    const mirror = n.at({ ...cruise, scan: 0, target: [-100, 700, -100] }).model;
    assert.ok(off.some((x, i) => Math.abs(x - mirror[i]) > 0.5));
  } finally {
    m.destroy();
    n.destroy();
  }
});

test("Approach repeater keeps climb, altitude and vertical deviation independent of AGL", () => {
  const m = panel(2413);
  try {
    const sink = m.at({
      ...cruise,
      flight: { ...cruise.flight, climb: -19.5, clearance: 12 },
      target: [3, 708, 4],
    });
    assert.ok(sink.tint && sink.roughness && sink.metallic);
    assert.equal((sink.tint[0] - 0.5) * 16384, 700);
    assert.equal((sink.tint[1] - 0.5) * 512, -19.5);
    assert.equal(sink.roughness * 65536, 10);
    assert.equal((sink.metallic - 0.5) * 16384, 8);
    const { target, ...free } = cruise;
    assert.ok(target);
    const blank = m.at(free);
    assert.equal(blank.roughness, 0);
    assert.equal(blank.metallic, 0.5);
  } finally {
    m.destroy();
  }
});

test("The brow reports a low pass before scan activity and switches to steady red on impact", () => {
  const m = panel(2405);
  try {
    const a = m.at(cruise);
    const b = m.at({ ...cruise, flight: { ...cruise.flight, clearance: 8 } });
    const c = m.at({ ...cruise, flight: { ...cruise.flight, crashed: true } });
    const d = m.at({ ...cruise, scan: 0 });
    assert.ok(a.tint && b.tint && c.tint && a.emissive && d.emissive);
    assert.ok(a.tint[2] > a.tint[0]);
    assert.ok(b.tint[0] > b.tint[2] && c.tint[1] < b.tint[1]);
    assert.ok(a.emissive > d.emissive);
    const e = m.at({ ...cruise, time: 17.12, flight: { ...cruise.flight, crashed: true } });
    assert.equal(e.emissive, c.emissive);
  } finally {
    m.destroy();
  }
});

test("The central heading tape and overhead signal repeat off-screen navigation on a narrow phone", () => {
  const m = panel(2410),
    n = panel(2405);
  try {
    const forward = { ...cruise, flight: { ...cruise.flight, heading: 0 } };
    function bearing(shot: Instruments) {
      const item = m.at(shot);
      assert.ok(item.tint);
      const bits = Math.round(Math.fround(item.tint[0]) * 262144);
      return bits % 512;
    }
    assert.equal(bearing(forward), 181 + 45);
    assert.equal(bearing({ ...forward, target: [-70, 611, 0] }), 181 - 90);
    const { target, ...empty } = forward;
    assert.ok(target);
    assert.equal(bearing(empty), 0);
    assert.equal(n.at(cruise).roughness, cruise.scan);
    assert.equal(n.at({ ...cruise, scan: 0.73 }).roughness, 0.73);
  } finally {
    m.destroy();
    n.destroy();
  }
});
