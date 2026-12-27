import assert from "node:assert/strict";
import { test } from "node:test";
import { allowsDebris, world } from "../placement.ts";

function mayScatter(u: number, v: number, r: number) {
  const [x, , z] = world(u, 0, v);
  return allowsDebris(x, z, r);
}
test("shore trees and scree clear the stranded hulls, pump inlets and floodgates", () => {
  for (const [x, z] of [
    [926, 278],
    [1467, 211],
    [983, 174],
    [733, 136],
    [230, 130],
    [-149, -55],
    [512, 233],
    [137, 656],
  ])
    assert.equal(mayScatter(x, z, 0), false);
  for (const [x, z] of [
    [1432, 128],
    [1150, 63],
    [670, 32],
    [-341, 72],
    [1683, 349],
  ])
    assert.equal(mayScatter(x, z, 6), true);
});
test("a boulder clears the rotated drydock corners only when its radius fits", () => {
  // The dock's southeast corner is at u=1510, v=356.
  assert.equal(mayScatter(1516, 364, 9.8), true);
  assert.equal(mayScatter(1516, 364, 10.2), false);
  assert.equal(mayScatter(1330, 137, 12), true);
  assert.equal(mayScatter(1330, 137, 24), false);
  assert.equal(allowsDebris(4206, 10316, 420), true);
});
