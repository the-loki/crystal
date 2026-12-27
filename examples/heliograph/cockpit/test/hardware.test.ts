import assert from "node:assert/strict";
import { test } from "node:test";
import { invert, transform, transformPoint } from "@crystal/geometry";
import { Frame } from "../../solar/frame.ts";
import { canopy } from "../canopy.ts";
import { alloy, housing, rim, softPanel } from "../case.ts";
import { coaming } from "../coaming.ts";
import { finish } from "../finish.ts";
import { retainer } from "../hardware.ts";
import { legend } from "../placards.ts";

test("Instrument lips are open and face the observer around every chamfer", () => {
  const f = new Frame();
  rim(f, 0.328, 0.129, 0.041, 0.034, 0.012, 0.007, alloy);
  const { vertices: v, indices } = f.finish();
  let positive = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 12,
      b = indices[i + 1] * 12,
      c = indices[i + 2] * 12;
    const x = (v[a] + v[b] + v[c]) / 3,
      y = (v[a + 1] + v[b + 1] + v[c + 1]) / 3;
    const area = (v[b] - v[a]) * (v[c + 1] - v[a + 1]) - (v[b + 1] - v[a + 1]) * (v[c] - v[a]);
    assert.ok(Math.abs(x) > 0.282 || Math.abs(y) > 0.104);
    assert.ok(area >= -1e-7);
    if (area > 1e-6) positive++;
  }
  assert.ok(positive >= 16);
});

test("Manufacturing detail stays in local metres across duplicate vertices and leaves labels intact", () => {
  const f = new Frame();
  f.block([0.4, 0, -1], [0.12, 0.075, 0.22], alloy);
  f.add(softPanel(0.43, 0.22, [0.1, 0.1, 0.1, 0.4]), [0, 0, -1.1]);
  const data = f.finish();
  const v = data.vertices,
    original = v.slice();
  finish(data);
  const seam = new Map<string, string>();
  for (let i = 0; i < v.length; i += 12) {
    const uv = v.subarray(i + 6, i + 8);
    const n = Math.round(v[i + 11] * 10);
    if (n === 4) assert.deepEqual(uv, original.subarray(i + 6, i + 8));
    else {
      assert.equal(n, 8);
      const key = v.subarray(i, i + 3).join();
      if (seam.has(key)) assert.equal(uv.join(), seam.get(key));
      seam.set(key, uv.join());
    }
  }
  assert.equal(seam.size, 8);
  assert.equal(new Set(seam.values()).size, 8);
});

test("No canopy triangle interpolates a layer tag into a luminous surface", () => {
  for (const mesh of [canopy(), coaming()]) {
    const { vertices: v, indices: t } = mesh;
    function layer(k: number) {
      return Math.round(v[t[k] * 12 + 11] * 10);
    }
    for (let i = 0; i < t.length; i += 3) {
      assert.equal(layer(i), layer(i + 1));
      assert.equal(layer(i), layer(i + 2));
    }
  }
});

test("Serial plates reserve enough matrix columns for every glyph and preserve the HR-07 stencil", () => {
  assert.equal(legend("HR-07").cells, 27);
  assert.equal(legend("HELIOGRAPH").cells, 54.5);
  assert.throws(() => legend("HR?07"));
  assert.throws(() => legend(""));
});

test("Narrow instrument latches have a convex cap on both sides of the bevel", () => {
  const f = new Frame();
  housing(f, 0.018, 0.087, 0.04, 0.016, alloy);
  const { vertices: v, indices } = f.finish();
  let caps = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 12,
      b = indices[i + 1] * 12,
      c = indices[i + 2] * 12;
    const z = v[a + 2];
    if (z !== v[b + 2] || z !== v[c + 2]) continue;
    const area = (v[b] - v[a]) * (v[c + 1] - v[a + 1]) - (v[b + 1] - v[a + 1]) * (v[c] - v[a]);
    if (!area) continue;
    assert.ok(z === 0 ? area > 0 : area < 0, "backward chamfer overlaps its neighbours");
    caps++;
  }
  assert.equal(caps, 16);
});

test("The instrument brow seals across the centre without opposing end caps", () => {
  const { vertices: v, indices } = coaming();
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 12;
    if (v[a + 1] < -0.42 || v[a + 1] > -0.32 || v[a + 2] > -1.05 || v[a + 2] < -1.22) continue;
    const face = [a, indices[i + 1] * 12, indices[i + 2] * 12];
    assert.ok(
      face.some((k) => Math.abs(v[k]) > 1e-6),
      "buried centre cap",
    );
  }
});

test("The tub trim runs behind the air outlets, clear of the lower vanes", () => {
  const { vertices: v } = canopy();
  for (const side of [-1, 1]) {
    const local = invert(transform([side * 0.79, -0.48, -0.917], [-0.174, -side * 0.506, 0]));
    for (let i = 0; i < v.length; i += 12) {
      if (Math.round(v[i + 11] * 10) !== 9) continue;
      const [x, y, z] = transformPoint(local, [v[i], v[i + 1], v[i + 2]]);
      if (Math.abs(x) < 0.078 && Math.abs(y) < 0.078)
        assert.ok(z < -0.003, `air outlet obstructed at ${x},${y},${z}`);
    }
  }
});

test("Both canopy releases carry a separate, legible lock plate", () => {
  const v = canopy().vertices;
  const counts = [0, 0];
  for (let i = 0; i < v.length; i += 12) {
    if (
      v[i + 11] !== Math.fround(0.4) ||
      v[i + 1] < -0.403 ||
      v[i + 1] > -0.285 ||
      v[i + 2] > -0.747
    )
      continue;
    if (Math.abs(v[i]) > 0.839) counts[Number(v[i] > 0)]++;
  }
  assert.deepEqual(counts, [4, 4]);
});

test("The dial surrounds have distinct metal finishes and preserve the glass aperture", () => {
  for (const side of [-1, 1]) {
    const f = new Frame();
    retainer(f, side);
    const v = f.finish().vertices;
    let colored = 0;
    for (let i = 0; i < v.length; i += 12) {
      if (v[i + 2] < 0.066) continue;
      const r = Math.hypot(v[i], v[i + 1]);
      assert.ok(r >= 0.094);
      if (r < 0.116 && side * (v[i + 10] - v[i + 8]) > 0.088) colored++;
    }
    assert.ok(colored > 50);
  }
});

test("The warm thrust gauge and cool approach display give the casting separate light spill", () => {
  function spill(x: number, y: number, z: number) {
    const f = new Frame();
    f.add(softPanel(0.012, 0.012, alloy), [x, y, z]);
    const mesh = f.finish();
    finish(mesh);
    const packed = mesh.vertices[11];
    assert.equal(Math.round(packed * 10), 8);
    return packed - 0.8;
  }
  assert.ok(spill(-0.557, -0.493, -1.013) < -0.021);
  assert.ok(spill(0.557, -0.493, -1.013) > 0.021);
  assert.ok(spill(0, -0.813, -0.776) > 0.021);
  assert.ok(Math.abs(spill(0.68, 0.53, 0.81)) < 0.001);
});

test("Spill fades continuously across the mullion between warm and cool displays", () => {
  const f = new Frame();
  for (let i = 0; i <= 180; i++)
    f.add(softPanel(0.001, 0.001, alloy), [-0.54 + i * 0.001, -0.503, -1.026]);
  const m = f.finish();
  finish(m);
  const v = m.vertices;
  const panelStride = 4 * 12;
  for (let i = 11 + panelStride; i < v.length; i += panelStride)
    assert.ok(Math.abs(v[i] - v[i - panelStride]) < 0.002);
});
