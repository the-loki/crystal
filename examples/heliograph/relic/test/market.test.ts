import assert from "node:assert/strict";
import { test } from "node:test";
import { relicColliders } from "../index.ts";
import { allowsDebris, world } from "../placement.ts";
import { field, gap, heightAt } from "./field.ts";

test("the old portico carries a continuous stepped street across the gully", () => {
  const hulls = relicColliders(heightAt);
  const route = [
    [530, 288],
    [618, 252],
    [894, 252],
    [948, 225],
    [993, 225],
  ];
  for (let i = 1; i < route.length; i++) {
    const [x, y] = route[i - 1],
      [end, top] = route[i];
    for (let u = x; u <= end; u++) {
      const elevation = y + ((top - y) * (u - x)) / (end - x);
      assert.equal(gap(hulls, world(u, elevation - 3, -175)), 0, `stair break at ${u}`);
      const [a, , b] = world(u, 0, -160);
      assert.equal(allowsDebris(a, b, 5), false);
    }
  }
});

test("the vault extends to the hillside and leaves an opening under the market", () => {
  const hulls = relicColliders(heightAt);
  for (const u of [618, 664, 894]) {
    const [x, , z] = world(u, 0, -175);
    for (let y = heightAt(x, z); y <= 241; y += 3) assert.equal(gap(hulls, world(u, y, -175)), 0);
  }
  for (let v = -201; v <= -133; v++) {
    const p = world(641, 179, v);
    assert.ok(gap(hulls, p) > 14);
    assert.ok(179 - heightAt(p[0], p[2]) > 14);
  }
});

test("the lower tenements have a stair up to the main street", () => {
  const hulls = relicColliders(heightAt);
  for (let v = -213; v <= -187; v++) {
    const y = 241 + ((v + 213) * 11) / 26;
    assert.equal(gap(hulls, world(639, y - 2, v)), 0);
  }
});

test("pier footings sink under the outer lip of the escarpment", () => {
  const hulls = relicColliders(heightAt);
  for (const x of [618, 664, 710, 756, 802, 848, 894]) {
    for (const u of [x - 7, x + 7]) {
      const [a, , b] = world(u, 0, -159);
      assert.equal(gap(hulls, [a, heightAt(a, b) - 1, b]), 0, `unsupported footing at ${u}`);
    }
  }
});

test("the sun shades shelter the market, with a collision envelope above the pedestrian lane", () => {
  const hulls = relicColliders(heightAt);
  const { city, meshes, paints } = field();
  try {
    const eye = world(637, 256, -175);
    const roofs = city
      .update(eye, 18, 1, eye, 0)
      .find((row) => row.pbr && paints.get(row.pbr) === 2112);
    assert.ok(roofs);
    const v = meshes.get(roofs.mesh)?.vertices;
    assert.ok(v);
    let count = 0;
    const tones = new Set<string>();
    for (let i = 0; i < v.length; i += 12) {
      if (Math.round(v[i + 11] * 10) !== 1) continue;
      const p = world(v[i], v[i + 1], v[i + 2]);
      assert.ok(gap(hulls, p) < 1.1, `fabric outside collision canopy ${p}`);
      const key = v.slice(i, i + 3).join();
      assert.ok(!tones.has(key), "coincident cloth would change its lit side with the camera");
      tones.add(key);
      assert.ok(p[1] > 259);
      count++;
    }
    assert.ok(count > 100);
    for (let x = 618; x <= 892; x++) assert.ok(gap(hulls, world(x, 255, -172)) >= 2.89);
  } finally {
    city.destroy();
  }
});

test("the cliff market reopens under the eclipse with lamps and solid stalls", () => {
  const hulls = relicColliders(heightAt);
  for (const x of [697, 767, 826]) assert.equal(gap(hulls, world(x, 254.4, -182)), 0);
  const { city } = field();
  try {
    const p = world(711, 258, -171);
    city.update(p, 12, 1, p, 1);
    const nearby = city
      .lights()
      .filter(
        ({ position: [x, y, z], radius, intensity }) =>
          Math.hypot(x - p[0], y - p[1], z - p[2]) < 72 && radius < 50 && intensity > 4,
      );
    assert.ok(nearby.length >= 3);
  } finally {
    city.destroy();
  }
});
