import assert from "node:assert/strict";
import { test } from "node:test";
import { operation, schema, validate } from "@crystal/agent";

test("Numeric vectors require the declared length and validate each component", () => {
  const input = schema.object({
    position: schema.vector(3, { minimum: -4, maximum: 4 }),
    rotation: schema.vector(4),
  });
  const op = operation({
    id: "transform.set",
    input,
    summary: "Position an entity",
    permission: "write",
    run({ position, rotation }) {
      const p: readonly [number, number, number] = position;
      const q: readonly [number, number, number, number] = rotation;
      return [p, q];
    },
  });
  const valid = { position: [0, 1, 2], rotation: [0, 0, 0, 1] };
  assert.equal(validate(op.input, valid), undefined);
  for (const position of [
    [0, 1],
    [0, 1, 2, 3],
    [0, 0, 5],
    [0, NaN, 0],
    [0, 0, false],
  ]) {
    assert.equal(validate(input, { ...valid, position })?.error.code, "INVALID_ARGUMENT");
  }
});
