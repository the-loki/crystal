import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { sitePose } from "../falls.ts";
import { allowsCascadePlant, channels } from "../placement.ts";
import { heightAt } from "./terrain.ts";

test("surveyed tributaries run from a buried source into deep, connected water", () => {
  assert.ok(channels.length >= 2);
  for (const river of channels) {
    const m = sitePose(river);
    let start = -Infinity,
      low = -Infinity;
    for (const [along, across, y, radius] of river.path) {
      const [x, , z] = transformPoint(m, [across, y, along]);
      assert.ok(along > start && y > low);
      assert.ok(radius >= 1.2 && radius < 20);
      if (start === -Infinity) assert.ok(heightAt(x, z) < -0.4 && y <= 0.1);
      if (along > 0)
        assert.ok(
          y - heightAt(x, z) > 0.12 && y - heightAt(x, z) < 5.1,
          `Poor channel survey at ${river.id} ${along}: ${y - heightAt(x, z)}`,
        );
      start = along;
      low = y;
    }
    assert.ok(start >= 80 && low > 11);
  }
});

test("the plant exclusion follows the stream while preserving the surrounding canopy", () => {
  assert.equal(allowsCascadePlant(2048, 8480, 26), true);
  for (const river of channels) {
    const m = sitePose(river);
    for (const [along, across, , radius] of river.path) {
      for (const dx of [-1, 1]) {
        const [x, , z] = transformPoint(m, [across + dx * radius, 0, along]);
        assert.equal(allowsCascadePlant(x, z, 0.12), false);
        const [a, , b] = transformPoint(m, [across + dx * (radius + 34), 0, along]);
        assert.equal(allowsCascadePlant(a, b, 4), true);
      }
    }
  }
});
