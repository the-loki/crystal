import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { createErg, ergSite } from "../index.ts";
import { skiffTrack } from "../skiffs.ts";
import { course } from "../stride.ts";
import { heightAt } from "./dunes.ts";
import { recorder } from "./recorder.ts";

test("a three-boat convoy rounds the station while two escorts follow the walker clear of the deck", () => {
  for (let time = 0; time < 900; time += 0.47) {
    const ships = Array.from({ length: 5 }, (_, i) => skiffTrack(i, time));
    const main = course(time);
    for (const [i, a] of ships.entries()) {
      const range = Math.hypot(a.x, a.z);
      assert.ok(range > 661 && range < 3211, String(range));
      const clear = Math.hypot(a.x - main.x, a.z - main.z);
      assert.ok(clear > 121 && (i < 3 || clear < 337), `clearance ${clear} at ${time}`);
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(a.x - ships[j].x, a.z - ships[j].z) > 51);
      const b = skiffTrack(i, time + 0.025);
      const advance = (b.x - a.x) * Math.sin(a.yaw) + (b.z - a.z) * Math.cos(a.yaw);
      assert.ok(advance > 0.052 && advance < 1.24);
    }
  }
});

test("ten independent planing runners stay on the dunes and a transparent wake trails the windward boat", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  let gap = 0;
  for (let t = 0; t < 124; t += 0.613) {
    const a = skiffTrack(0, t);
    const eye = [ergSite[0] + a.x, ergSite[1], ergSite[2] + a.z] as const;
    const rows = field.update(eye, t, 0, ergSite, 0);
    const find = (name: string) =>
      rows.filter((b) => String(b.instances[0].motionId).includes(`/${name}/`));
    const skids = find("ski").flatMap((b) => b.instances);
    assert.equal(skids.length, 10);
    for (const { model } of skids) {
      const y = heightAt(model[12], model[14]);
      gap = Math.max(gap, Math.abs(y - model[13]));
      for (const offset of [-8, 8]) {
        const [x, y, z] = transformPoint(model, [0, 0, offset]);
        assert.ok(y - heightAt(x, z) > -1.49);
      }
    }
    const wake = find("wake");
    assert.ok(wake.length && wake.every((b) => b.transparent && !b.castShadow));
    const hull = find("skiff")[0].instances[0].model;
    for (const puff of wake[0].instances.slice(0, 6)) {
      assert.ok(
        (puff.model[12] - hull[12]) * hull[8] + (puff.model[14] - hull[14]) * hull[10] < -5,
      );
    }
  }
  assert.ok(gap < 1.47, `Runner above the sand by ${gap}`);
  field.destroy();
});
test("a wind wake advances continuously between frames and only recycles while transparent", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  const a = skiffTrack(0, 0.3);
  const eye = [ergSite[0] + a.x, ergSite[1], ergSite[2] + a.z] as const;
  function read(t: number) {
    const rows = field.update(eye, t, 0, ergSite, 0);
    const b = rows.find((b) => String(b.instances[0].motionId).includes("/wake/"));
    assert.ok(b);
    return b.instances
      .slice(0, 9)
      .map(({ model, parameter }) => ({ m: model.slice(12), opacity: parameter ?? 0 }));
  }
  let last = read(0);
  for (let i = 1; i <= 190; i++) {
    const current = read(i / 60);
    for (const [j, p] of current.entries()) {
      if (Math.min(p.opacity, last[j].opacity) > 0.02)
        assert.ok(
          Math.hypot(p.m[0] - last[j].m[0], p.m[2] - last[j].m[2]) < 2.7,
          `puff ${j} jumped on frame ${i}`,
        );
    }
    last = current;
  }
  field.destroy();
});
test("the two skiff formations share meshes but only submit spray and shadows nearby", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  const a = skiffTrack(0, 0);
  const eye = [ergSite[0] + a.x, ergSite[1], ergSite[2] + a.z] as const;
  const rows = field.update(eye, 0, 0, ergSite, 0);
  const decks = rows.filter((b) => String(b.instances[0].motionId).includes("/skiff/"));
  assert.equal(decks.length, 2);
  assert.equal(decks[0].mesh, decks[1].mesh);
  assert.deepEqual(
    decks.map((b) => b.castShadow),
    [true, false],
  );
  assert.equal(rows.filter((b) => String(b.instances[0].motionId).includes("/wake/")).length, 1);
  assert.equal(field.inspect().meshes, r.meshes.size);
  field.destroy();
});
