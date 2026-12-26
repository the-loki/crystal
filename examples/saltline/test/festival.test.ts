import assert from "node:assert/strict";
import { test } from "node:test";
import { gateHalfWidth, gates } from "../field.ts";
import { gateArrows, gateFace, gateVisible } from "../gates.ts";
import { courseLength, distanceToRoad, road, station, trackPosition } from "../road.ts";
import { chevrons, gantries, signFace } from "../sprint.ts";

test("the race arch and arrows mark the timing lines and the outside of each bend", () => {
  assert.deepEqual(
    gantries.map((row) => row.d),
    [36, courseLength],
  );
  const boards = chevrons();
  assert.ok(boards.length > 21);
  for (const { lane, d, way } of boards) {
    assert.ok(Math.abs(lane) > 8.85 && Math.abs(lane) < 12);
    assert.ok(way * lane < 0 && way * road(d + 9).bend > 0);
  }
  for (const id of ["start", "finish", "left", "right", "flag"] as const) {
    const mesh = signFace(id);
    assert.ok(mesh.indices.length >= 6);
    for (let i = 0; i < mesh.vertices.length; i += 12) {
      const [u, v] = mesh.vertices.subarray(i + 6, i + 8);
      assert.ok(u > 0 && v > 0 && u < 1 && v < 1);
      assert.ok(mesh.vertices[i + 5] < -0.5);
    }
  }
});
test("drive-through gates match their actual rewards on the graded asphalt", () => {
  for (const [i, [d, lane]] of gates.entries()) {
    const pad = gateArrows(i);
    for (let k = 0; k < pad.vertices.length; k += 12) {
      const p = [pad.vertices[k], pad.vertices[k + 1], pad.vertices[k + 2]] as const;
      const s = station(p),
        x = distanceToRoad(p, s);
      assert.ok(Math.abs(x - lane) < gateHalfWidth + 0.01);
      const clearance = p[1] - trackPosition(s, x)[1];
      assert.ok(clearance > 0.005 && clearance < 0.062);
    }
    assert.ok(gateVisible(i, d - 60, i - 1));
    assert.ok(!gateVisible(i, d + 1, i));
    assert.ok(!gateVisible(i, d - 2, i));
    assert.ok(!gateVisible(i, d - 1600, -1));
  }
  assert.ok(gateFace().vertices.every(Number.isFinite));
});
