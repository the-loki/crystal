import assert from "node:assert/strict";
import { test } from "node:test";
import { nozzle } from "../engine.ts";
import { Kit } from "../kit.ts";
import { spinePanel } from "../stern.ts";

function parts() {
  const kit = new Kit("nozzle");
  nozzle(kit);
  return [...kit.build()];
}

test("The vector bearing armour clears fixed hoops throughout a turn", () => {
  const plate = parts().find(({ kind }) => kind === "bearing");
  assert.ok(plate);
  assert.equal(plate.bone, "nozzle");
  const v = plate.data.vertices;
  let standOff = 0;
  for (let i = 0; i < v.length; i += 12) {
    const [x, y, z] = v.subarray(i, i + 3);
    const r = Math.hypot(x, y, z);
    assert.ok(Math.abs(x) < 0.485);
    assert.ok(r < 0.607);
    if (r > 0.568) standOff++;
    for (const rail of [0.164, 0.331]) assert.ok(Math.abs(Math.abs(x) - rail) > 0.017);
  }
  assert.ok(standOff > v.length / 24);
});

test("The outer fuel rail has gaps between emitters and a cooler perimeter at each throat", () => {
  const core = parts().find(({ kind }) => kind === "core");
  assert.ok(core);
  const v = core.data.vertices;
  const radial = [];
  const blue = [];
  for (let i = 0; i < v.length; i += 12) {
    if (Math.hypot(v[i], v[i + 1]) < 0.252) continue;
    radial.push(Math.atan2(v[i + 1], v[i]));
    blue.push(v[i + 10]);
  }
  radial.sort((a, b) => a - b);
  radial.push(radial[0] + Math.PI * 2);
  let gaps = 0;
  for (let i = 1; i < radial.length; i++) if (radial[i] - radial[i - 1] > 0.107) gaps++;
  assert.ok(gaps >= 6);
  assert.ok(Math.min(...blue) < 0.15 && Math.max(...blue) > 0.71);
});

test("The trailing throat stiffener is pressed into each petal between its hinge and lip", () => {
  const petal = parts().find(({ kind }) => kind === "petal");
  assert.ok(petal);
  const v = petal.data.vertices;
  const height = [];
  for (let i = 0; i < v.length; i += 12) {
    if (Math.abs(v[i + 2] + 0.817) > 0.001 || Math.abs(v[i + 6]) > 0.057) continue;
    height.push(Math.hypot(v[i], v[i + 1]));
  }
  assert.ok(Math.max(...height) - Math.min(...height) > 0.012);
});

test("The dorsal access channel has two separate locks inside the raised fairing", () => {
  const kit = new Kit("body");
  spinePanel(kit);
  const channel = [...kit.build()].find(({ kind }) => kind === "alloy");
  assert.ok(channel);
  const v = channel.data.vertices;
  const locks = [];
  for (let i = 0; i < v.length; i += 12) {
    if (v[i + 8] < 0.67 || v[i + 9] > 0.31 || v[i + 1] < 0.45) continue;
    assert.ok(Math.abs(v[i]) < 0.158);
    locks.push(v[i + 2]);
  }
  assert.ok(Math.max(...locks) - Math.min(...locks) > 1.18);
});
