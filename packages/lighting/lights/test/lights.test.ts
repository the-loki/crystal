import assert from "node:assert/strict";
import { test } from "node:test";
import { ForwardPlus, type Light } from "@crystal/lights";

const point = {
  type: "point",
  position: [0, 0, 1],
  color: [1, 0.2, 0.3],
  intensity: 1.5,
  radius: 3,
} as const;
const spot = {
  ...point,
  type: "spot",
  direction: [0, 0, -2],
  innerAngle: 0.2,
  outerAngle: 0.4,
} as const;

test("Light lists are snapshots and invalid updates preserve the last list", () => {
  const lamps = new ForwardPlus({ maxLights: 2 });
  const input: Light[] = [structuredClone(point), structuredClone(spot)];
  lamps.setLights(input);
  input[0].intensity = 99;
  Object.assign(input[1].position, { 0: 6 });
  const first = lamps.list();
  assert.equal(first[0].intensity, 1.5);
  assert.equal(first[1].position[0], 0);
  Object.assign(first[0].color, { 0: 4 });
  assert.equal(lamps.list()[0].color[0], 1);
  assert.throws(() => lamps.setLights([point, spot, spot]), /maxLights/);
  assert.throws(() => lamps.setLights([{ ...point, radius: 0 }]), /radius/);
  assert.throws(() => lamps.setLights([{ ...point, intensity: Infinity }]), /intensity/);
  assert.throws(() => lamps.setLights([{ ...point, color: [0, 1, -1] }]), /color/);
  assert.throws(() => lamps.setLights([{ ...point, position: [0, NaN, 0] }]), /position/);
  assert.throws(() => lamps.setLights([{ ...spot, direction: [0, 0, 0] }]), /direction/);
  assert.throws(() => lamps.setLights([{ ...spot, outerAngle: 0.1 }]), /cone/);
  assert.throws(() => lamps.setLights([{ ...spot, outerAngle: Math.PI }]), /cone/);
  assert.equal(lamps.list().length, 2);
  lamps.setLights([]);
  assert.deepEqual(lamps.list(), []);
});

test("Invalid grid limits fail independently of GPU setup", () => {
  for (const opts of [{ maxLights: 0 }, { maxLights: 4.5 }, { maxPerTile: 0 }, { tileSize: 9 }])
    assert.throws(() => new ForwardPlus(opts), RangeError);
});

test("Sparse input and non-numeric cone angles cannot reach the GPU", () => {
  const lamps = new ForwardPlus();
  assert.throws(() => lamps.setLights(new Array<Light>(3)), /light/i);
  const bad: Light = { ...spot };
  Object.assign(bad, { innerAngle: "0.2" });
  assert.throws(() => lamps.setLights([bad]), /cone/);
});
