import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { sitePose } from "../falls.ts";
import { createCascade } from "../index.ts";
import { rimstone } from "../opal.ts";
import { channels } from "../placement.ts";
import { stream } from "../stream.ts";
import { recorder } from "./recorder.ts";
import { heightAt } from "./terrain.ts";

test("broken rimstone pools flank the salt spring with sealed skirts and horizontal water", () => {
  const site = channels.find((c) => c.salt);
  assert.ok(site);
  const m = sitePose(site);
  const { vertices: v, indices } = rimstone(site, heightAt);
  assert.ok(
    v.every(Number.isFinite) && indices.every((i) => i < v.length / 12) && indices.length < 168000,
  );
  let water = 0,
    rims = 0,
    dry = 0,
    left = 0,
    right = 0;
  const levels = new Set<number>();
  for (let i = 0; i < v.length; i += 12) {
    const [a, y, b] = transformPoint(m, [v[i], v[i + 1], v[i + 2]]);
    const floor = heightAt(a, b);
    assert.ok(y < floor + 4.69, `Tall overhang at ${a},${b} ${y - floor}`);
    if (v[i + 7] === 1) assert.ok(y < floor - 0.14, "Open limestone skirt");
    if (y < floor) continue;
    if (v[i] < -21) left++;
    if (v[i] > 21) right++;
    if (v[i + 7] < 0.09 && v[i + 8] > 0.5) {
      assert.ok(v[i + 4] > 0.95);
      levels.add(y);
      water++;
    } else if (v[i + 7] < 0.09) dry++;
    else rims++;
  }
  assert.ok(
    water > 400 && rims > 5000 && dry > 156 && left > 660 && right > 660 && levels.size >= 11,
    JSON.stringify({ water, rims, dry, left, right, levels: levels.size }),
  );
});

test("salt shelves are one immutable draw, released with the small springs", () => {
  const port = recorder(),
    stage = createCascade(port, heightAt);
  try {
    const rows = stage.update([2440, 31, 2904], 23);
    const pools = rows.filter((b) => b.instances[0].motionId === "cascade/opal/terrace");
    assert.equal(pools.length, 1);
    assert.equal(pools[0].revision, 0);
    assert.equal(pools[0].castShadow, false);
  } finally {
    stage.destroy();
  }
  assert.equal(port.live(), 0);
});

test("spillways curve across each pool while the centerline remains wet", () => {
  const site = channels.find((c) => c.salt);
  assert.ok(site);
  const model = sitePose(site);
  const {
    water: { vertices: v },
  } = stream(site, heightAt);
  const crests = new Map<number, number[]>();
  for (let i = 0; i < v.length; i += 12) {
    const progression = v[i + 7];
    const depths = crests.get(progression) ?? [];
    depths.push(v[i + 2]);
    crests.set(progression, depths);
    if (v[i + 6] !== 0.5) continue;
    const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
    assert.ok(y > heightAt(x, z) + 0.023);
  }
  const curved = [...crests.values()].filter(
    (span) => Math.max(...span) - Math.min(...span) > 1.68,
  );
  assert.ok(curved.length > 109, `Flat spillways ${curved.length}`);
});

test("salt-stained stone banks and sparse reed clumps tie the terraces into the island", () => {
  const site = channels.find((c) => c.salt);
  assert.ok(site);
  const { stones, plants } = stream(site, heightAt);
  assert.ok(stones.length > 128 && stones.length < 460);
  assert.ok(plants.length > 110 && plants.length < 570);
  let bank = 0,
    outside = 0,
    wet = 0,
    dry = 0;
  for (const {
    center: [x, y, z],
    size: [, h],
    wet: moisture,
  } of stones) {
    assert.ok(y - 0.5 * h <= heightAt(x, z) + 0.03);
    const d = Math.abs(Math.sin(site.bank) * (x - site.x) - Math.cos(site.bank) * (z - site.z));
    if (d < 13) bank++;
    if (d > 33) outside++;
    if (moisture > 0.71) wet++;
    if (moisture < 0.26) dry++;
  }
  assert.ok(
    outside > 35 && bank > 50 && wet > 42 && dry > 22,
    JSON.stringify({ bank, outside, wet, dry }),
  );
});
