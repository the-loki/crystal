import assert from "node:assert/strict";
import { test } from "node:test";
import * as geometry from "@crystal/geometry";
import * as math from "@crystal/math";

test("Geometry re-exports the same transform and camera functions as math", () => {
  assert.equal(geometry.camera, math.camera);
  assert.equal(geometry.cameraPath, math.cameraPath);
  assert.equal(geometry.invert, math.invert);
  assert.equal(geometry.lookAt, math.lookAt);
  assert.equal(geometry.multiply, math.multiply);
  assert.equal(geometry.orthographic, math.orthographic);
  assert.equal(geometry.perspective, math.perspective);
  assert.equal(geometry.quaternion, math.quaternion);
  assert.equal(geometry.transform, math.transform);
  assert.equal(geometry.transformPoint, math.transformPoint);
});
