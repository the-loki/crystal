import { test } from "node:test";
import { assertDistinctFaces } from "../../test/faces.ts";
import { chalk } from "../draft.ts";
import { sign } from "../sign.ts";

test("raised lettering has no double front at stroke joints or crossings", () => {
  const mesh = sign("0123456789ACEHILNOQRSTVX-", 6, chalk);
  assertDistinctFaces(mesh, 0.0001, "all");
});
