import { test } from "node:test";
import { assertDistinctFaces } from "../../test/faces.ts";
import { chalk } from "../draft.ts";
import { sign } from "../sign.ts";

test("raised lettering has no double front at stroke joints or crossings", () => {
  const mesh = sign("0123456789ACEHILNOQRSTVX-", 6, chalk);
  // Give each stroke a contrasting finish so identical ink can't mask a join.
  for (let i = 0; i < mesh.vertices.length; i += 12)
    mesh.vertices[i + 8] = Math.floor(i / (24 * 12));
  assertDistinctFaces(mesh, 0.0001);
});
