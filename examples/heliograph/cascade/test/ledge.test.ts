import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { cliffs, headwater, sitePose } from "../falls.ts";
import { cascadeColliders } from "../index.ts";
import { cliffStones, rockFace, travertine } from "../ledge.ts";
import { heightAt } from "./terrain.ts";

test("wet rock shelves tie each spring to the heightfield and keep the main channel open", () => {
  for (const site of cliffs) {
    const m = sitePose(site);
    const stones = cliffStones(site, heightAt);
    assert.deepEqual(cliffStones(site, heightAt), stones);
    assert.ok(stones.length >= 22);
    for (const row of stones) {
      const {
        center: [x, y, z],
        size: [w, h, d],
      } = row;
      assert.ok(y - h * 0.5 <= heightAt(x, z) + 0.01, `Floating ledge at ${[x, y, z]}`);
      const across = (x - site.x) * m[8] + (z - site.z) * m[10];
      if (Math.abs((x - site.x) * m[0] + (z - site.z) * m[2]) < 38)
        assert.ok(across - 0.51 * Math.hypot(d, w) > -13);
    }
    for (const jet of site.jets)
      for (const f of [0, 0.3, 0.65]) {
        const [x, y, z] = transformPoint(m, headwater(jet, 0.5, f));
        const supported = stones.some(({ center: [cx, cy, cz], size: [w, h, d], yaw }) => {
          const dx = x - cx,
            dz = z - cz;
          return (
            Math.abs(y - (cy + h * 0.5)) < 2 &&
            Math.abs(Math.cos(yaw) * dx - Math.sin(yaw) * dz) < 0.47 * w &&
            Math.abs(Math.sin(yaw) * dx + Math.cos(yaw) * dz) < 0.47 * d
          );
        });
        assert.ok(supported || heightAt(x, z) > y - 1, `Unsupported spring at ${x},${z}`);
      }
  }
});
test("layered limestone closes at both ends, keeps finite normals and has bounded triangle counts", () => {
  for (let k = 0; k < 4; k++) {
    const { vertices: v, indices } = travertine(k);
    assert.ok(v.every(Number.isFinite) && indices.every((i) => i < v.length / 12));
    assert.ok(indices.length <= 1024);
    for (let i = 0; i < v.length; i += 12) {
      assert.ok(Math.abs(v[i]) <= 0.58 && Math.abs(v[i + 1]) <= 0.53 && Math.abs(v[i + 2]) <= 0.58);
      if (v[i + 7] > 0.14 && v[i + 7] < 0.76) assert.ok(v[i] * v[i + 3] + v[i + 2] * v[i + 5] > 0);
      if (v[i + 7] === 0 || v[i + 7] === 1) assert.ok(v[i + 1] * v[i + 4] > 0.29);
    }
  }
});
test("only substantial outcrops add static flight obstacles", () => {
  assert.deepEqual(
    cascadeColliders(() => 45),
    [],
  );
  const boxes = cascadeColliders(heightAt);
  assert.ok(boxes.length >= 8 && boxes.length < 150);
  for (const box of boxes) assert.ok(box.size.every((v) => v > 0));
});

test("the mineral apron follows the real cliff profile with a recessed perimeter", () => {
  for (const site of cliffs) {
    const pose = sitePose(site),
      { vertices: v, indices } = rockFace(site, heightAt);
    assert.ok(indices.length < 75000 && indices.every((i) => i < v.length / 12));
    assert.ok(v.every(Number.isFinite));
    let exposed = 0,
      base = Infinity,
      crest = 0;
    for (let i = 0; i < v.length; i += 12) {
      const x = v[i],
        y = v[i + 1],
        z = v[i + 2];
      const [a, , b] = transformPoint(pose, [x, y, z]);
      assert.ok(v[i + 5] < -0.001);
      const distance = heightAt(a, b) - y;
      const edge = v[i + 6] === 0 || v[i + 6] === 1 || v[i + 7] === 0 || v[i + 7] === 1;
      if (distance >= 0) continue;
      assert.ok(!edge, `Exposed apron ends at ${[x, y, z]}`);
      const [c, , d] = transformPoint(pose, [x, y, z + 2.6]);
      assert.ok(heightAt(c, d) > y - 0.04, "Rock separates too far from the actual terrain");
      exposed++;
      base = Math.min(base, y);
      crest = Math.max(crest, y);
    }
    assert.ok(exposed > v.length / 36 && base < 9 && crest > site.jets[0].height * 0.91);
  }
});

test("the wet apron has a meandering silhouette and stops short of the broken rim", () => {
  for (const site of cliffs) {
    const { vertices: v } = rockFace(site, heightAt);
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < v.length; i += 12) {
      if (v[i + 6] !== 0) continue;
      lo = Math.min(lo, v[i]);
      hi = Math.max(hi, v[i]);
      assert.ok(v[i + 1] < site.jets[0].height - 7);
    }
    assert.ok(hi - lo > 10);
  }
});

test("talus fans break the smooth shore, with a few larger stones and many wet pebbles", () => {
  for (const site of cliffs) {
    const stones = cliffStones(site, heightAt);
    const shore = stones.filter((s) => s.center[1] < 9);
    assert.ok(shore.length >= 72 && shore.length < 324);
    const wet = shore.filter(
      (s) => s.center[1] - s.size[1] * 0.5 < 0 && s.center[1] + s.size[1] * 0.5 > 0,
    );
    assert.ok(wet.length > 10 && wet.length < shore.length * 0.75);
    assert.ok(shore.some((s) => s.size[0] > 4) && shore.some((s) => s.size[0] < 0.7));
  }
});

test("the fractured quarry faces have hard changes in normal instead of a rounded silhouette", () => {
  for (let k = 0; k < 4; k++) {
    const { vertices: v } = travertine(k);
    const directions = new Map<string, number>();
    let edges = 0;
    for (let i = 0; i < v.length; i += 12) {
      const key = `${v[i]}/${v[i + 1]}/${v[i + 2]}`;
      const first = directions.get(key);
      if (first === undefined) directions.set(key, i);
      else if (v[first + 3] * v[i + 3] + v[first + 4] * v[i + 4] + v[first + 5] * v[i + 5] < 0.91)
        edges++;
    }
    assert.ok(edges >= 34, `Few creased edges on shape ${k}: ${edges}`);
  }
});

test("wet talus includes rounded shoulders and sharply undercut shelves", () => {
  const profiles = Array.from({ length: 4 }, (_, kind) => {
    const v = travertine(kind).vertices;
    let crown = 0,
      waist = 0;
    for (let i = 0; i < v.length; i += 12) {
      const radius = Math.hypot(v[i], v[i + 2]);
      if (Math.round(v[i + 7] * 9) === 7) crown = Math.max(crown, radius);
      if (Math.round(v[i + 7] * 9) === 4) waist = Math.max(waist, radius);
    }
    return crown / waist;
  });
  assert.ok(Math.min(...profiles) < 0.7 && Math.max(...profiles) > 0.96, profiles.join());
});
