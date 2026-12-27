import assert from "node:assert/strict";
import { test } from "node:test";
import { createErg, ergSite } from "../index.ts";
import { heightAt } from "./dunes.ts";
import { points, recorder } from "./recorder.ts";

test("a descending aircraft lights the approach markers and the scan fills a separate ring", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  function read(h: number, active: number) {
    const [x, y, z] = ergSite;
    const rows = field.update(ergSite, 21.6, active, [x, y + h, z], 0);
    function signal(name: string) {
      const b = rows.find((b) => String(b.instances[0].motionId).includes(`/${name}/`));
      assert.ok(b);
      return b.instances[0].parameter;
    }
    return [signal("approach"), signal("survey")];
  }
  assert.deepEqual(read(860, 0), [0, 0]);
  assert.deepEqual(read(60, 0), [1, 0]);
  assert.deepEqual(read(41, 0.66), [1, 0.66]);
  assert.deepEqual(read(75, 1), [1, 1]);
  field.destroy();
});

test("the bridge lies below the deck and crosses a dune on embedded piers", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  const list = field.update(ergSite, 0, 0, ergSite, 0);
  let highest = -Infinity,
    lowest = Infinity,
    pierCount = 0;
  const bridge = list.filter((b) => String(b.instances[0].motionId).includes("/approach/"));
  assert.ok(bridge.length);
  points(bridge, r.meshes, ergSite, (x, y, z) => {
    if (z < 55) highest = Math.max(y, highest);
    if (Math.abs(x) < 1) lowest = Math.min(lowest, y);
  });
  points(list, r.meshes, ergSite, (x, y, z) => {
    if (
      z > 41 &&
      z < 166 &&
      Math.abs(x) < 20 &&
      y + ergSite[1] <= heightAt(x + ergSite[0], z + ergSite[2])
    )
      pierCount++;
  });
  assert.ok(highest <= -0.11 && lowest > -0.95);
  assert.ok(pierCount >= 6);
  field.destroy();
});

test("the opposed inlet turbines rotate in the nacelle plane beside the approach", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  function sample(t: number) {
    const batch = field
      .update(ergSite, t, 0.43, ergSite, 0.3)
      .find((b) => String(b.instances[0].motionId).includes("/inlet/"));
    assert.ok(batch && !batch.castShadow);
    assert.equal(batch.instances.length, 2);
    return batch.instances.map(({ model: m }) => m.slice());
  }
  const left = sample(0),
    right = sample(0.1);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(left[i].slice(8), right[i].slice(8));
    assert.ok(Math.abs(left[i][12] - ergSite[0]) > 97);
  }
  assert.ok((left[0][1] - right[0][1]) * (left[1][1] - right[1][1]) < 0);
  field.destroy();
});

test("working lights brighten under the eclipse and retire when leaving the wind station", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  function levels(shadow: number) {
    field.update(ergSite, 6, 0, ergSite, shadow);
    const lamps = field.lights();
    assert.ok(lamps.length >= 8 && lamps.length <= 24);
    return lamps.reduce((sum, l) => sum + l.intensity, 0);
  }
  assert.ok(levels(1) > levels(0) * 1.62);
  field.update([14750, 1115, 7351], 6, 0.8, ergSite, 1);
  assert.equal(field.lights().length, 0);
  field.destroy();
});
