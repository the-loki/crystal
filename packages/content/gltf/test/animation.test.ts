import assert from "node:assert/strict";
import { test } from "node:test";
import { parseGLB } from "../src/index.ts";
import { rig } from "./rig.ts";

function clipFixture() {
  const f = rig();
  delete f.nodes[2].skin;
  delete f.attrs.JOINTS_0;
  delete f.attrs.WEIGHTS_0;
  return f;
}

test("Hermite samples scale derivatives by seconds and clamp at the endpoint", () => {
  const model = parseGLB(clipFixture().build());
  model.sample(2, 1);
  assert.equal(model.matrices[1][0], 1.75);
  for (const seconds of [-1, 0, 2, 4]) {
    model.sample(2, seconds);
    assert.equal(model.matrices[1][0], 1);
  }
  model.destroy();
});

test("Local pose blends use the rest state for missing channels and the short quaternion arc", () => {
  const model = parseGLB(clipFixture().build());
  model.sample(2, 1);
  model.blend(0, 1, 1, 1, 0.5);
  const elbow = model.matrices[1];
  assert.ok(Math.abs(elbow[12] - 0.65) < 1e-6);
  assert.ok(Math.abs(elbow[1] - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(elbow[0] - Math.SQRT1_2) < 1e-6);
  model.blend(2, 1, 0, 1, 1);
  assert.equal(elbow[0], 1);
  assert.throws(() => model.blend(2, 0, 0, 0, 1.2), /weight/);
  assert.throws(() => model.blend(0, 0, 3, 0, 0), /clip/);
  model.destroy();
  assert.throws(() => model.blend(0, 0, 1, 0, 0), /destroyed/);
});

test("Cubic quaternion tangents remain non-unit and the interpolated rotation is normalized", () => {
  const f = clipFixture();
  const channel = f.clips[2];
  channel.channels[0].target.path = "rotation";
  channel.samplers[0].output = f.field(
    "VEC4",
    4,
    new Float32Array([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]),
  );
  const model = parseGLB(f.build());
  model.sample(2, 1);
  assert.ok(Math.abs(model.matrices[1][0] + 0.6) < 1e-6);
  assert.ok(Math.abs(model.matrices[1][1] - 0.8) < 1e-6);
  model.destroy();
  channel.samplers[0].output = 6;
  assert.throws(() => parseGLB(f.build()), /shape|counts/);
});

test("Packed signed and unsigned quaternion keys tolerate quantization but reject corrupt magnitudes", () => {
  for (const type of [5120, 5121, 5122, 5123]) {
    const f = clipFixture();
    const signed = type % 2 === 0,
      max = [127, 255, 32767, 65535][type - 5120];
    const q = Math.round(Math.SQRT1_2 * max);
    const values = [0, 0, 0, max, 0, 0, signed ? -q : q, signed ? -q : q];
    const data =
      type < 5122 ? new Uint8Array(values) : new Uint8Array(new Uint16Array(values).buffer);
    const index = f.field("VEC4", 4, data, true);
    Object.assign(f.accessors[index], { componentType: type, count: 2 });
    f.clips[1].samplers[0].output = index;
    const model = parseGLB(f.build());
    model.sample(1, 0.5);
    assert.ok(Math.abs(model.matrices[1][1] - Math.SQRT1_2) < 1e-5);
    model.destroy();
    data.fill(0);
    assert.throws(() => parseGLB(f.build()), /rotation/);
  }
});

test("A cached primitive cannot hide unsupported influence sets", () => {
  const f = rig();
  f.primitives.push({ ...f.primitives[0], attributes: { ...f.attrs, JOINTS_1: f.attrs.JOINTS_0 } });
  assert.throws(() => parseGLB(f.build()), /influences/);
});
