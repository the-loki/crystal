import { strictEqual } from "node:assert";
import { test } from "node:test";
import type { Maybe, Nullable, Optional } from "../src/index.ts";

test("Optional and nullable values are explicit at API boundaries", () => {
  const values: [Optional<number>, Nullable<number>, Maybe<string>] = [undefined, null, "ok"];
  strictEqual(values[2], "ok");
  // @ts-expect-error Optional values cannot carry null.
  const missing: Optional<string> = null;
  // @ts-expect-error Nullable values cannot carry undefined.
  const empty: Nullable<number> = undefined;
  strictEqual(missing, null);
  strictEqual(empty, undefined);
});
