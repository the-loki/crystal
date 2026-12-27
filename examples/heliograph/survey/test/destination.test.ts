import assert from "node:assert/strict";
import { test } from "node:test";
import { World } from "@crystal/core";
import { destination } from "../destination.ts";
import { aim } from "../route.ts";
import { start } from "../state.ts";
import { contracts } from "../trials.ts";

test("The cockpit and the HUD follow the same waypoint, contract or map pin", () => {
  const session = start(new World().create(), [], [0, 0, 0]);
  const point = () => destination(session, (_, z) => z);
  session.phase = "flight";
  assert.deepEqual(point(), aim(0, 0));
  session.phase = "roam";
  assert.equal(point(), undefined);
  session.marker = { x: 110, z: 77 };
  assert.deepEqual(point(), [110, 109, 77]);
  session.marker.z = -14;
  assert.deepEqual(point(), [110, 32, -14]);
  session.journal.selected = 2;
  assert.deepEqual(point(), contracts[2].approach);
  session.journal.stage = "hold";
  assert.deepEqual(point(), [8224, 104, -2016]);
  session.journal.selected = 3;
  assert.deepEqual(point(), contracts[3].position);
});
