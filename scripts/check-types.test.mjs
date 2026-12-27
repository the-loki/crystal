import assert from "node:assert/strict";
import { test } from "node:test";
import { findNullUnions } from "./check-types.mjs";

test("Nullable unions are only defined by the public generic aliases", () => {
  const sample = [
    "const ok: Optional<number> = undefined",
    "type Result = (null) | string",
    "function run(): Promise<undefined | number> { throw Error() }",
    "type Kind = 'null' | 'undefined'",
    "type Optional<T> = T | undefined",
  ].join("\n");
  assert.deepEqual(findNullUnions("consumer.ts", sample), [2, 3, 5]);
  assert.deepEqual(findNullUnions("packages/runtime/core/src/types.ts", sample), [2, 3]);
});
