import assert from "node:assert/strict";
import { test } from "node:test";
import { transform } from "@crystal/geometry";
import { parseGLB } from "@crystal/gltf";
import { jointBounds, poseBounds } from "../src/skinning/bounds.ts";
import { deform } from "../src/skinning/cpu.ts";
import { rig } from "./rig.ts";

test("Per-joint bounds contain every weighted vertex under shear, mirrored scale and large translations", () => {
  const model = parseGLB(rig().build());
  const [{ mesh, skin }] = model.primitives;
  assert.ok(skin);
  const data = jointBounds(mesh.vertices, skin);
  const out = deform(mesh, skin);
  for (let step = 0; step < 100; step++) {
    const m = transform([step - 50, 3, -7], [step, 0.4 * step, 1], [-2, 3, 4]);
    m[4] += 1.5;
    skin.rig.palette.set(m, 16);
    const [min, max] = poseBounds(data, skin.rig.palette);
    out.update();
    for (let i = 0; i < out.vertices.length; i += 12) {
      for (let j = 0; j < 3; j++) {
        const v = out.vertices[i + j];
        assert.ok(v >= min[j] && v <= max[j]);
      }
    }
    const v = out.vertices,
      t = out.tangents;
    assert.ok(t);
    assert.equal(t[7], 1);
    assert.ok(Math.abs(v[15] * t[4] + v[16] * t[5] + v[17] * t[6]) < 1e-6);
  }
  model.destroy();
});
