import assert from "node:assert/strict";
import { test } from "node:test";
import { createErg, ergColliders, ergSite } from "../index.ts";
import { courier } from "../kites.ts";
import { heightAt } from "./dunes.ts";
import { points, recorder } from "./recorder.ts";

const [x, y, z] = ergSite;
test("both carved towers and the stone arch receive collision while a broad through-flight remains", () => {
  const r = recorder(),
    district = createErg(r, heightAt);
  const boxes = ergColliders();
  for (const [cx, cz, yaw] of [
    [-407, -183, 0.31],
    [348, -245, -0.61],
  ]) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const center = [cx + x, y, cz + z] as const;
    const rows = district.update(center, 0, 0, ergSite, 0);
    let deck = Infinity,
      left = 0,
      right = 0;
    points(rows, r.meshes, center, (u, h, v) => {
      const a = u * c - v * s,
        w = u * s + v * c;
      if (Math.abs(w) > 30 || Math.abs(a) > 76) return;
      if (Math.abs(a) < 21 && h > -13) deck = Math.min(deck, h);
      if (a < -39) left = Math.max(left, h);
      if (a > 39) right = Math.max(right, h);
    });
    assert.ok(
      deck > 39 && deck < 115 && left > 43 && right > 44,
      JSON.stringify({ deck, left, right }),
    );
    const stone = boxes.filter(
      (b) => Math.hypot(b.center[0] - center[0], b.center[2] - center[2]) < 94,
    );
    assert.ok(stone.length >= 5);
    for (const b of stone) {
      const a = (b.center[0] - center[0]) * c - (b.center[2] - center[2]) * s;
      if (Math.abs(a) < 21 + b.size[0] / 2) assert.ok(b.center[1] - b.size[1] / 2 - y > 36);
    }
  }
  district.destroy();
});

test("the air traffic passes above the stone gates and clears the transport line", () => {
  const boxes = ergColliders();
  for (let frame = 0; frame < 336; frame++) {
    for (const slot of [0, 2]) {
      const p = courier(frame / 4, slot);
      if (p.airborne < 0.8) continue;
      for (const b of boxes) {
        const dx = p.x + x - b.center[0],
          dy = p.y + y - b.center[1],
          dz = p.z + z - b.center[2];
        if (Math.abs(dy) > b.size[1] / 2 + 9) continue;
        const c = Math.cos(b.yaw ?? 0),
          s = Math.sin(b.yaw ?? 0);
        assert.ok(
          Math.abs(c * dx - s * dz) > b.size[0] / 2 + 14 ||
            Math.abs(s * dx + c * dz) > b.size[2] / 2 + 14,
          `Courier ${slot} touched ${JSON.stringify(b)} at ${frame / 4}`,
        );
      }
    }
  }
});

test("wind-carved pillars close at their seam and taper to a sealed tip in both levels of detail", () => {
  const r = recorder(),
    district = createErg(r, heightAt);
  for (const d of [0, 3070]) {
    const rocks = district
      .update([x, y + d, z], 0, 0, ergSite, 0)
      .filter((b) => b.instances.length === 7);
    assert.equal(rocks.length, 1);
    const v = r.meshes.get(rocks[0].mesh)?.vertices;
    assert.ok(v);
    let row = 12;
    while (v[row + 7] === 0) row += 12;
    for (let i = 0; i < v.length; i += row) {
      const a = i,
        b = i + row - 12;
      assert.ok(Math.hypot(v[a] - v[b], v[a + 1] - v[b + 1], v[a + 2] - v[b + 2]) < 0.0001);
    }
    const j = v.length - row;
    for (let i = j; i < v.length; i += 12)
      assert.ok(Math.hypot(v[i] - v[j], v[i + 1] - v[j + 1], v[i + 2] - v[j + 2]) < 0.0001);
  }
  district.destroy();
});

test("local arch lights are aimed at both stone keys and fade outside the station", () => {
  const district = createErg(recorder(), heightAt);
  district.update(ergSite, 1, 0, ergSite, 1);
  for (const [cx, cz, k] of [
    [-407, -183, 1],
    [348, -245, 0.847],
  ]) {
    const spill = district.lights().filter(({ position: [u, h, v], radius }) => {
      const d = Math.hypot(x + cx - u, y + 78 * k - h, z + cz - v);
      return d < radius * 0.86 && d > 16;
    });
    assert.ok(spill.length >= 2);
  }
  district.update([x - 1771, y, z], 1, 0, ergSite, 1);
  assert.equal(district.lights().length, 0);
  district.destroy();
});
