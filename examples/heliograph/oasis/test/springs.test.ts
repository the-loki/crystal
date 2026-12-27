import assert from "node:assert/strict";
import { test } from "node:test";
import { recorder } from "../../cascade/test/recorder.ts";
import { heightAt } from "../../cascade/test/terrain.ts";
import { createOasis } from "../index.ts";
import { createWetland } from "../placement.ts";
import { oasisColliders, springs } from "../springs.ts";
import { tufa } from "../tufa.ts";
import { waterGeometry } from "../water.ts";

function corridor(x: number, z: number) {
  const a = x - 4912,
    b = z - 11104;
  const t = Math.max(0, Math.min(1, (824 * a - 632 * b) / (824 ** 2 + 632 ** 2)));
  return Math.hypot(a - 824 * t, b + 632 * t);
}

test("spring stacks anchor below the height field and frame both sides of the low pass", () => {
  const wet = createWetland(heightAt);
  try {
    const stacks = springs(wet);
    assert.deepEqual(springs(wet), stacks);
    let left = 0,
      right = 0;
    for (const {
      foot: [x, y, z],
      size: [w, h, d],
    } of stacks) {
      assert.ok(y < heightAt(x, z));
      assert.ok(y + h > wet.heightAt(x, z) - 0.25);
      const r = 0.61 * Math.hypot(w, d);
      assert.ok(corridor(x, z) > 25 + r, `Encroaches on run at ${x}, ${z}`);
      if (y + h > 93 && x < 5700 && corridor(x, z) < 150) {
        if ((x - 4912) * 632 + (z - 11104) * 824 < 0) left++;
        else right++;
      }
    }
    assert.ok(
      left >= 2 && right >= 2,
      `Expected tall silhouettes on both sides, saw ${left}/${right}`,
    );
  } finally {
    wet.destroy();
  }
});

test("solid spring stacks have fitted static boxes with a clean flight envelope", () => {
  const wet = createWetland(heightAt);
  try {
    const shapes = oasisColliders(wet);
    assert.ok(shapes.length > 55 && shapes.length <= 250, `${shapes.length} colliders`);
    for (const {
      center: [x, y, z],
      size: [w, h, d],
      yaw = 0,
    } of shapes) {
      assert.ok([x, y, z, w, h, d, yaw].every(Number.isFinite) && Math.min(w, h, d) > 0);
      assert.ok(corridor(x, z) > 25 + 0.5 * Math.hypot(w, d));
    }
    for (const {
      foot: [x, y, z],
      size: [w, h],
    } of springs(wet)) {
      if (y + h - wet.heightAt(x, z) < 2.5 || w < 2.1) continue;
      assert.ok(
        shapes.some(
          ({ center: [u, v, s], size: [, a] }) => u === x && s === z && v + a * 0.5 > y + h - 0.87,
        ),
      );
    }
  } finally {
    wet.destroy();
  }
  const desert = createWetland(() => 350);
  try {
    assert.deepEqual(oasisColliders(desert), []);
  } finally {
    desert.destroy();
  }
});

test("wind-fluted towers retain continuous normals and a fixed, bounded shadow set", () => {
  const wet = createWetland(heightAt);
  const port = recorder(),
    stage = createOasis(port, wet);
  try {
    const stacks = springs(wet);
    let faces = 0;
    for (const k of new Set(stacks.map((s) => s.profile))) {
      const { vertices: v, indices: i } = tufa(k);
      assert.ok(v.every(Number.isFinite) && i.every((n) => n < v.length / 12));
      assert.ok(i.length > 260);
      let rim = 0;
      const columns = v.findIndex((n, i) => i % 12 === 6 && n === 1);
      const stride = columns - 6;
      for (let j = 0; j < v.length; j += 12) {
        const x = v[j],
          y = v[j + 1],
          z = v[j + 2];
        assert.ok(Math.abs(Math.hypot(v[j + 3], v[j + 4], v[j + 5]) - 1) < 1e-5);
        assert.ok(y >= 0 && y <= 1.03 && Math.max(Math.abs(x), Math.abs(z)) < 0.68);
        rim = Math.max(rim, y);
        if (v[j + 6] === 0)
          for (let m = 0; m < 6; m++) assert.ok(Math.abs(v[j + m] - v[j + m + stride]) < 1e-5);
      }
      assert.ok(rim > 0.976);
      faces += (stacks.filter((s) => s.profile === k).length * i.length) / 3;
    }
    assert.ok(faces < 220000, `${faces} static faces`);
    const rock = (t: number) =>
      stage
        .update([5191, 78, 10729], t)
        .filter((b) => String(b.instances[0]?.motionId).startsWith("oasis/spring/"));
    const first = rock(7),
      later = rock(9);
    assert.equal(
      first.reduce((sum, b) => sum + b.instances.length, 0),
      stacks.length,
    );
    assert.ok(
      first.length <= 8 &&
        first.every((b, i) => b === later[i] && b.castShadow && b.revision === 0),
    );
  } finally {
    stage.destroy();
    wet.destroy();
  }
});

test("gravel shelves tint water around spring mouths without moving its depth contour", () => {
  const wet = createWetland(heightAt);
  try {
    const { vertices: v } = waterGeometry(wet)[0].mesh;
    let affected = 0;
    for (let i = 0; i < v.length; i += 12) {
      const d = Math.hypot(v[i] - 5182, v[i + 2] - 10761);
      if (d < 35 && v[i + 9] < 0.124) affected++;
      if (corridor(v[i], v[i + 2]) < 20) assert.ok(Math.abs(v[i + 9] - 0.148) < 0.005);
    }
    assert.ok(affected > 8, `Only ${affected} shallows`);
    const { vertices: f } = tufa(5);
    let broad = 0;
    for (let i = 0; i < f.length; i += 12)
      if (f[i + 1] > 0.968 && Math.hypot(f[i], f[i + 2]) > 0.201) broad++;
    assert.ok(broad > 6, "gravel should have broad tops near the waterline");
  } finally {
    wet.destroy();
  }
});

test("a wing clearing the crown of a tall stack avoids the wide base collider", () => {
  const wet = createWetland(heightAt);
  try {
    const boxes = oasisColliders(wet);
    for (const {
      foot: [x, y, z],
      size: [w, h],
      profile,
    } of springs(wet)) {
      if (profile >= 3 || h < 38) continue;
      const crown = boxes.find(
        ({ center: [u, v, r], size: [, b] }) => x === u && z === r && v + b * 0.5 >= y + h - 0.47,
      );
      assert.ok(crown && crown.size[0] < 0.5 * w && crown.size[1] <= 0.19 * h);
    }
  } finally {
    wet.destroy();
  }
});
