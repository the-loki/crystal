import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { cliffs, flights, headwater, jetTime, openCliffs, point, sitePose } from "../falls.ts";
import { heightAt } from "./terrain.ts";

test("the canyon outlets exist only on the measured cliffs and enter deep water", () => {
  assert.deepEqual(openCliffs(heightAt), cliffs);
  assert.equal(openCliffs(() => 0).length, 0);
  assert.equal(openCliffs(() => -12).length, 0);
  let high = 0;
  for (const site of cliffs) {
    const m = sitePose(site);
    for (const jet of site.jets) {
      high = Math.max(high, jet.height);
      const [a, , b] = transformPoint(m, point(jet, 0.5, 1));
      assert.ok(heightAt(a, b) < -2);
      const [x, y, z] = transformPoint(m, point(jet, 0.5, 0));
      assert.ok(Math.abs(heightAt(x, z) - y) < 18, `Detached source at ${[x, y, z]}`);
    }
  }
  assert.ok(high >= 280);
});

test("independent jets accelerate under gravity without clipping the cliff or spanning the channel", () => {
  for (const site of cliffs) {
    const model = sitePose(site);
    for (const jet of site.jets) {
      const dt = jetTime(jet);
      const [, , start] = point(jet, 0.5, 0),
        [, , end] = point(jet, 0.5, 1);
      assert.ok((start - end) / dt > 2 && (start - end) / dt < 14);
      assert.ok(end > -15);
      let last = point(jet, 0.5, 0)[1];
      for (let i = 1; i <= 60; i++) {
        const v = i / 60;
        const p = point(jet, 0.5, v);
        const [x, y, z] = transformPoint(model, p);
        assert.ok(y < last);
        assert.ok(Math.abs(y - (jet.height - 0.5 * 9.81 * (dt * v) ** 2)) < 0.01);
        assert.ok(
          y >= heightAt(x, z) - 0.2,
          `Clipped ${site.id} at ${[x, y, z]} by ${heightAt(x, z) - y}`,
        );
        last = y;
      }
      assert.ok(Math.abs(last) < 0.001);
    }
  }
});

test("the falls share one finite mesh per gorge with a consistent water-facing winding", () => {
  for (const site of cliffs) {
    const { vertices: v, indices } = flights(site);
    assert.ok(indices.length > 96 && indices.length < 74000);
    assert.ok(v.every(Number.isFinite));
    assert.ok(indices.every((i) => i < v.length / 12));
    let invalid = 0;
    for (let i = 0; i < v.length; i += 12) if (v[i + 5] > 0.02 && v[i + 7] > 0.02) invalid++;
    assert.equal(invalid, 0);
  }
});

test("breaking jets fan out unevenly while tight upper streams hug the lip", () => {
  for (const site of cliffs)
    for (const jet of site.jets) {
      const span = (v: number) => point(jet, 1, v)[0] - point(jet, 0, v)[0];
      assert.ok(span(0.94) > span(0.05) * 1.87);
      assert.ok(span(0.14) < span(0.9));
      let lo = Infinity,
        hi = -Infinity;
      for (let i = 0; i <= 32; i++) {
        const p = point(jet, i / 32, 0.75);
        lo = Math.min(lo, p[2]);
        hi = Math.max(hi, p[2]);
      }
      assert.ok(hi - lo > 2.7, "Missing profile relief in a breaking jet");
    }
});

test("the stream above each lip meets the free-fall mesh without a gap or backward step", () => {
  for (const site of cliffs)
    for (const jet of site.jets)
      for (let i = 0; i <= 21; i++) {
        const lip = point(jet, i / 21, 0);
        assert.deepEqual(headwater(jet, i / 21, 0), lip);
        let prev = lip;
        for (let j = 1; j <= 18; j++) {
          const p = headwater(jet, i / 21, j / 18);
          assert.ok(p[1] >= prev[1] && p[2] > prev[2]);
          prev = p;
        }
        assert.ok(prev[2] > lip[2] + 11);
      }
});
