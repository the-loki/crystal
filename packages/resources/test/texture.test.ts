import assert from "node:assert/strict";
import test from "node:test";
import { textureBytes } from "../src/index.ts";

test("texture accounting includes mip tails, sample counts and array layers", () => {
  const desc = {
    width: 5,
    height: 3,
    depthOrArrayLayers: 4,
    format: "rgba16float",
    mipLevelCount: 3,
  } as const;
  assert.equal(textureBytes(desc), 8 * (15 + 2 + 1) * 4);
  assert.equal(textureBytes({ ...desc, dimension: "3d" }), 8 * (15 * 4 + 2 * 2 + 1));
  assert.equal(textureBytes({ width: 8, height: 2, sampleCount: 4, format: "depth24plus" }), 256);
  assert.equal(
    textureBytes({ width: 5, height: 8, format: "bc1-rgba-unorm", mipLevelCount: 4 }),
    8 * (4 + 1 + 1 + 1),
  );
  assert.equal(textureBytes({ width: 14, height: 10, format: "astc-10x5-unorm-srgb" }), 64);
  assert.throws(() => textureBytes({ ...desc, width: 1.5 }), RangeError);
  assert.throws(() => textureBytes({ ...desc, mipLevelCount: 80 }), RangeError);
  assert.throws(() => textureBytes({ ...desc, width: Number.MAX_SAFE_INTEGER }), RangeError);
});
