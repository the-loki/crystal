import assert from "node:assert/strict";
import { test } from "node:test";
import { createErg, ergColliders, ergSite } from "../index.ts";
import { courier } from "../kites.ts";
import { heightAt } from "./dunes.ts";
import { recorder } from "./recorder.ts";

test("four wind couriers cycle through paired docks without crossing the scan approach or the sails", () => {
  const min = [Infinity, Infinity, Infinity, Infinity],
    max = [0, 0, 0, 0];
  for (let i = 0; i <= 1680; i++) {
    const p = min.map((_, slot) => courier(i / 20, slot));
    for (const [j, a] of p.entries()) {
      min[j] = Math.min(min[j], a.y);
      max[j] = Math.max(max[j], a.y);
      assert.ok(Math.abs(a.x) > 209 && a.z <= 68.01);
      assert.ok(a.y + ergSite[1] > heightAt(a.x + ergSite[0], a.z + ergSite[2]) + 25);
      const b = courier(i / 20 + 0.016, j);
      assert.ok(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < 1.35);
      for (let k = 0; k < j; k++)
        assert.ok(Math.hypot(p[k].x - a.x, p[k].y - a.y, p[k].z - a.z) > 190);
    }
  }
  for (const [j, y] of min.entries()) assert.ok(Math.abs(y - 40) < 0.01 && max[j] > 408);
});
test("the west courier waits on its platform before departure and reuses its mesh when airborne", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  const rows = field.update(ergSite, 0, 0, ergSite, 0);
  const hull = rows.find((b) => String(b.instances[0].motionId).includes("/courier/"));
  assert.ok(hull && hull.instances.length === 4);
  const at = hull.instances[0].model.slice();
  field.update(ergSite, 7, 0, ergSite, 0);
  assert.deepEqual(at, hull.instances[0].model);
  field.update(ergSite, 31, 0, ergSite, 0);
  assert.ok(hull.instances[0].model[13] > at[13] + 115);
  const boxes = ergColliders();
  assert.ok(
    boxes.some(
      (b) =>
        Math.hypot(b.center[0] - at[12], b.center[2] - at[14]) < 2 &&
        Math.abs(b.center[1] + b.size[1] * 0.5 + 2.14 - at[13]) < 0.05,
    ),
  );
  field.destroy();
});
test("courier pitch and yaw follow the three-dimensional tangent through ascent and approach", () => {
  for (let time = 9.125; time < 84; time += 0.125) {
    const a = courier(time, 0),
      b = courier(time + 0.002, 0);
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z;
    const forward =
      (Math.sin(a.yaw) * dx + Math.cos(a.yaw) * dz) * Math.cos(a.pitch) - dy * Math.sin(a.pitch);
    assert.ok(forward > Math.hypot(dx, dy, dz) * 0.99995, `Tangent error at ${time}`);
  }
});
