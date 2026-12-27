import assert from "node:assert/strict";
import { test } from "node:test";
import { createErg, ergSite } from "../index.ts";
import { course } from "../stride.ts";
import { heightAt } from "./dunes.ts";
import { points, recorder } from "./recorder.ts";

const { x, z } = course(0);
const cx = x + ergSite[0],
  cz = z + ergSite[2];
const cy = heightAt(cx, cz);
test("the walking collector carries a sail above a long hull with eight spread feet", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  const rows = field.update([cx, cy + 44, cz - 233], 0, 0, ergSite, 0);
  const batch = (name: string) =>
    rows.filter((b) => String(b.instances[0].motionId).includes(`/${name}/`));
  const feet = batch("pad");
  assert.ok(feet[0] && feet[0].instances.length === 8);
  let min = Infinity,
    max = -Infinity,
    span = 0;
  points(
    [...batch("keel"), ...batch("rig"), ...batch("foils")],
    r.meshes,
    [cx, cy, cz],
    (x, y, z) => {
      max = Math.max(max, y);
      min = Math.min(min, y);
      span = Math.max(span, Math.hypot(x, z));
    },
  );
  assert.ok(span > 77 && max > 178 && min > 9);
  const before = feet[0].instances[0].model.slice();
  field.update([cx, cy + 44, cz - 233], 2.63, 0, ergSite, 0);
  assert.notDeepEqual(feet[0].instances[0].model, before);
  field.update([cx, cy + 44, cz - 233], 0, 0, ergSite, 0);
  assert.deepEqual(feet[0].instances[0].model, before);
  field.destroy();
});
test("the walking machinery and its shadows retire before the horizon silhouette", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  function bound(distance: number) {
    const rows = field.update([cx, cy + 58 + distance, cz], 0, 0, ergSite, 0);
    const boat = rows.filter(
      (b) =>
        Math.abs(b.instances[0].model[12] - cx) < 104 &&
        Math.abs(b.instances[0].model[14] - cz) < 106,
    );
    return [boat.length, boat.filter((b) => b.castShadow).length];
  }
  const [near, cast] = bound(60),
    [mid, off] = bound(1540),
    [far] = bound(4650);
  assert.ok(near > mid && mid > far && far > 0);
  assert.ok(cast > 0 && off === 0);
  assert.equal(bound(9100)[0], 0);
  field.destroy();
});
test("dust separates from the foot after contact and fades where the foot last landed", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  function stamp(t: number) {
    const rows = field.update([cx, cy + 15, cz - 110], t, 0, ergSite, 0);
    const spray = rows.find((b) => String(b.instances[0].motionId).includes("/footfall/"));
    assert.ok(spray?.transparent && !spray.castShadow);
    const p = spray.instances[0];
    return { m: p.model.slice(), density: p.parameter ?? 0 };
  }
  const impact = stamp(0.141),
    tail = stamp(2.67);
  assert.ok(impact.density > 0.6 && tail.density < 0.16);
  assert.ok(tail.m[12] > impact.m[12] + 4);
  assert.ok(tail.m[13] > impact.m[13] + 1);
  assert.ok(tail.m[0] > impact.m[0]);
  assert.deepEqual(stamp(0.141), impact);
  const far = field.update([cx, cy + 3110, cz], 0.141, 0, ergSite, 0);
  assert.ok(!far.some((b) => String(b.instances[0].motionId).includes("/footfall/")));
  field.destroy();
});
test("the stern pair spins in opposite directions while its bearings follow the hull", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  function poses(time: number) {
    const rows = field.update([cx, cy + 75, cz - 115], time, 0, ergSite, 0);
    const keel = rows.find((b) => String(b.instances[0].motionId).includes("/keel/"));
    const pair = rows.find((b) => String(b.instances[0].motionId).includes("/screw/"));
    assert.ok(keel && pair && pair.instances.length === 2);
    const m = keel.instances[0].model;
    return pair.instances.map(({ model: n }) => {
      let cross = 0,
        axis = 0;
      for (let j = 0; j < 3; j++) {
        cross += m[j + 4] * n[j];
        axis += m[j + 8] * (n[12 + j] - m[12 + j]);
      }
      assert.ok(axis < -82 && axis > -86);
      return cross;
    });
  }
  const [left, right] = poses(0.241);
  assert.ok(left * right < -0.3);
  assert.deepEqual(poses(0.241), [left, right]);
  field.destroy();
});
