import assert from "node:assert/strict";
import { test } from "node:test";
import { localReflectionSize } from "@crystal/environment/local";

test("Local reflections reserve the mip chain, a shared reverse depth face and instance uploads", () => {
  const size = localReflectionSize({ size: 32, capacity: 12 });
  const upload = 64 + 12 * 80;
  assert.deepEqual(size, {
    size: 32,
    capacity: 12,
    levels: 6,
    ram: upload,
    vram: upload + 32 * 32 * 4 + 8 * 6 * (1024 + 256 + 64 + 16 + 4 + 1),
  });
  for (const capacity of [-1, 0, 1.2, Infinity, 1000000])
    assert.throws(() => localReflectionSize({ capacity }), RangeError);
  for (const size of [-1, 15, 17, 1024])
    assert.throws(() => localReflectionSize({ size }), RangeError);
});
