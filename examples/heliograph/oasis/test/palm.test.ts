import assert from "node:assert/strict";
import { test } from "node:test";
import { Memory } from "@crystal/resources";
import { recorder } from "../../cascade/test/recorder.ts";
import { heightAt } from "../../cascade/test/terrain.ts";
import { createOasis } from "../index.ts";
import { crown } from "../palm.ts";
import { createWetland } from "../placement.ts";

test("folded fans and feather palms retain the same canopy envelope at flight distance", () => {
  let bytes = 0;
  for (const wide of [false, true]) {
    const rows: [number, number, number][] = [];
    for (const lod of [0, 1, 2, 3] as const) {
      const { vertices: v, indices: i } = crown(wide, lod);
      const again = crown(wide, lod);
      assert.deepEqual(v, again.vertices);
      assert.ok(v.every(Number.isFinite) && i.every((n) => n < v.length / 12));
      bytes += v.byteLength + i.byteLength;
      let height = -Infinity,
        width = 0,
        bottom = Infinity;
      const colors = new Set<number>();
      for (let s = 0; s < v.length; s += 12) {
        const x = v[s],
          y = v[s + 1],
          z = v[s + 2];
        bottom = Math.min(y, bottom);
        height = Math.max(y, height);
        width = Math.max(width, Math.hypot(x, z));
        assert.ok(Math.abs(Math.hypot(v[s + 3], v[s + 4], v[s + 5]) - 1) < 0.001);
        colors.add(Math.round(10 * v[s + 11]));
      }
      assert.ok(
        bottom < -0.045 && height > 0.921 && height < 1.16 && width > 0.188 && width < 0.421,
        `lod ${lod} at ${bottom}/${height}/${width}`,
      );
      if (lod === 0) assert.ok([1, 2, 3, 4].every((c) => colors.has(c)));
      rows.push([i.length / 3, height, width]);
    }
    assert.ok(
      rows[0][0] > 2400 &&
        rows[0][0] < 7000 &&
        rows[1][0] < 1530 &&
        rows[2][0] < 370 &&
        rows[3][0] < 104,
      JSON.stringify(rows),
    );
    for (const [, height, width] of rows)
      assert.ok(
        Math.abs(height - rows[0][1]) < 0.074 && Math.abs(width - rows[0][2]) < 0.059,
        JSON.stringify(rows),
      );
  }
  assert.ok(bytes < 1.9 * 1024 * 1024, `${bytes} bytes`);
});

test("wind bends visible palms but does not invalidate static projections or move roots", () => {
  const memory = new Memory(),
    wet = createWetland(heightAt, memory),
    port = recorder();
  const stage = createOasis(port, wet, memory);
  try {
    const update = (t: number, wind: number) => {
      const all = stage.update([5016, 74, 11191], t, undefined, wind);
      const palms = all.filter((b) => String(b.instances[0]?.motionId).startsWith("oasis/palm/"));
      const shadow = palms.filter((b) => b.shadowOnly);
      const view = palms.filter((b) => !b.shadowOnly);
      return { view, shadow, roots: view.flatMap((b) => b.instances.map((x) => x.model.slice())) };
    };
    const first = update(23, 0.83),
      later = update(23.926, 0.83);
    assert.ok(first.roots.length > 425 && first.view.length <= 8);
    assert.ok(
      first.shadow.length === 2 &&
        first.shadow.every((b, i) => b.revision === 0 && b === later.shadow[i]),
    );
    assert.ok(first.view.every((b) => !b.castShadow));
    assert.ok(first.roots.filter((a, i) => Math.abs(a[4] - later.roots[i][4]) > 0.015).length > 23);
    for (const [i, a] of first.roots.entries())
      assert.deepEqual(a.slice(12), later.roots[i].slice(12));
    assert.deepEqual(first.roots, update(23, 0.83).roots);
    assert.deepEqual(update(8, 0).roots, update(11, 0).roots);
    assert.ok(memory.status().ram.used > 250000 && memory.status().ram.used < 1450000);
    const back = stage.update([5016, 5194, 11191], 7);
    assert.ok(!back.some((b) => String(b.instances[0]?.motionId).startsWith("oasis/palm/")));
  } finally {
    stage.destroy();
    wet.destroy();
  }
  assert.equal(port.live(), 0);
  assert.equal(memory.status().count, 0);
});

test("close-up broken leaf sheaths emerge from the curved shaft instead of floating", () => {
  for (const style of [true, false]) {
    const v = crown(style, 0).vertices;
    let roots = 0,
      green = 0;
    for (let i = 0; i < v.length; i += 12) {
      const group = Math.round(10 * v[i + 11]),
        y = v[i + 1];
      if (group === 2 && v[i + 7] === 1) green++;
      if (
        group !== 3 ||
        v[i + 7] !== 0 ||
        y < 0.39 ||
        y > 0.65 ||
        Math.hypot(v[i], v[i + 2]) > 0.076
      )
        continue;
      const t = (y + 0.056) / 0.806;
      const dx = v[i] - 0.008 * Math.sin(t * Math.PI * 2);
      const dz = v[i + 2] - 0.012 * Math.sin(t * Math.PI);
      assert.ok(Math.hypot(dx, dz) < 0.018, `Detached scar radius ${Math.hypot(dx, dz)}`);
      roots++;
    }
    assert.ok(roots >= 46 && green > 870, `roots ${roots}, blades ${green}`);
  }
});

test("fan LOD keeps each surviving petiole aligned with a near branch", () => {
  function junctions(level: 0 | 1 | 2) {
    const v = crown(true, level).vertices;
    const joints = new Set<string>();
    for (let i = 0; i < v.length; i += 12) {
      if (
        v[i + 7] !== 0 ||
        v[i + 6] !== 0.5 ||
        v[i + 1] < 0.62 ||
        Math.hypot(v[i], v[i + 2]) < 0.038
      )
        continue;
      joints.add(`${v[i].toFixed(5)},${v[i + 1].toFixed(5)},${v[i + 2].toFixed(5)}`);
    }
    return joints;
  }
  const high = junctions(0);
  for (const lod of [1, 2] as const) {
    const coarse = junctions(lod);
    assert.ok(coarse.size > 12 && [...coarse].every((p) => high.has(p)));
  }
});
