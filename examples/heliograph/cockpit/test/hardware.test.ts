import assert from "node:assert/strict";
import { test } from "node:test";
import { Frame } from "../../solar/frame.ts";
import { canopy } from "../canopy.ts";
import { alloy, rim, softPanel } from "../case.ts";
import { coaming } from "../coaming.ts";
import { finish } from "../finish.ts";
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
