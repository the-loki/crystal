import { strict as assert } from "node:assert";
import { test } from "node:test";
import { probeSize } from "@crystal/environment";

test("A probe budgets all six faces, roughness levels, diffuse convolution and BRDF table before allocation", () => {
  const { size, levels, diffuse, table, bytes, samples } = probeSize({ size: 32, samples: 32 });
  assert.equal(size, 32);
  assert.equal(levels, 6);
  assert.equal(diffuse, 32);
  assert.equal(table, 128);
  assert.equal(samples, 32);
  assert.equal(bytes, 64 + 8 * ((1024 + 256 + 64 + 16 + 4 + 1 + 1024) * 6 + 128 * 128));
  for (const size of [-1, 0, 4, 17, 1024, Infinity, NaN])
    assert.throws(() => probeSize({ size }), RangeError);
  for (const samples of [0, 2, 23.5, 2048]) assert.throws(() => probeSize({ samples }), RangeError);
});
