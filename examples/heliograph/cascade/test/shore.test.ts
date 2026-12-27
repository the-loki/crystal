import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { cliffs, sitePose } from "../falls.ts";
import { foreshore, shoreWash } from "../shore.ts";
import { heightAt } from "./terrain.ts";

test("the bank fills bare gaps with low irregular steps embedded in the old relief", () => {
  for (const site of cliffs) {
    const { mesh } = foreshore(site, heightAt);
    const { vertices: v, indices } = mesh;
    const pose = sitePose(site);
    assert.ok(v.every(Number.isFinite) && indices.every((i) => i < v.length / 12));
    assert.ok(indices.length < 34000);
    let exposed = 0,
      low = 0,
      top = 0;
    for (let i = 0; i < v.length; i += 12) {
      const [x, y, z] = transformPoint(pose, [v[i], v[i + 1], v[i + 2]]);
      if (y < 0) {
        low++;
        continue;
      }
      const floor = heightAt(x, z);
      if (y <= floor) continue;
      const u = v[i + 6],
        t = v[i + 7];
      assert.ok(u > 0 && u < 1 && t > 0 && t < 1, `Open wet edge at ${[x, y, z]}`);
      top = Math.max(top, y);
      exposed++;
      assert.ok(y <= 1.57);
      assert.ok(floor >= -11, `Bank in deep water at ${[x, y, z]}`);
    }
    assert.ok(exposed > 900 && top > 1.02 && low > 380);
  }
});

test("drift foam straddles the irregular true wet line and dissipates within a few meters", () => {
  for (const site of cliffs) {
    const bank = foreshore(site, heightAt);
    const { vertices: v, indices } = shoreWash(bank);
    assert.ok(v.every(Number.isFinite) && indices.length < 4300);
    let ends = 0,
      water = 0,
      width = 0;
    for (let i = 0; i < v.length; i += 12) {
      const t = v[i + 6],
        u = v[i + 7];
      const section = Math.round(bank.steps * t);
      const [x, , z] = bank.point(section, 2);
      assert.ok(Math.abs(v[i] - x) < 0.01 && v[i + 4] > 0);
      assert.ok(v[i + 1] > 0.004 && v[i + 1] < 0.106);
      if (u === 0) {
        water++;
        width = Math.max(width, z - v[i + 2]);
        assert.ok(v[i + 2] < z - 0.5);
      } else if (u === 1) {
        ends++;
        assert.ok(v[i + 2] > z + 0.06 && v[i + 2] < z + 1.2);
      }
    }
    assert.ok(ends === water && ends === bank.steps + 1 && width < 5.1 && width > 2.4);
  }
});
