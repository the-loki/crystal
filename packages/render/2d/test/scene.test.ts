import assert from "node:assert/strict";
import { test } from "node:test";
import {
  atlasFrame,
  camera2D,
  compose,
  frameAt,
  intersect,
  invert,
  overlaps,
  transformPoint,
} from "@crystal/2d";

test("Camera zoom and rotation compose with local transforms and invert pointer coordinates", () => {
  const camera = camera2D({ x: 50, y: 60, rotation: Math.PI / 2, zoom: 2 }, 320, 180);
  const local = compose(camera, [1, 0, 0, 1, 50, 60]);
  const center = transformPoint(local, { x: 0, y: 0 });
  assert.ok(Math.abs(center.x - 160) < 1e-8 && Math.abs(center.y - 90) < 1e-8);
  const screen = transformPoint(local, { x: 5, y: 0 });
  assert.ok(Math.abs(screen.x - 160) < 1e-8 && Math.abs(screen.y - 80) < 1e-8);
  const world = transformPoint(invert(camera), screen);
  assert.ok(Math.abs(world.x - 55) < 1e-8 && Math.abs(world.y - 60) < 1e-8);
  assert.throws(() => invert([1, 2, 2, 4, 0, 0]));
  assert.throws(() => camera2D({ x: 1, y: 2, zoom: 0 }, 100, 100));
});

test("Circle and rectangle contact tests require interior overlap", () => {
  const box = { x: 0, y: 0, width: 10, height: 10 };
  const ball = { x: 12, y: 12, radius: 3 };
  assert.equal(overlaps(box, ball), true);
  assert.equal(overlaps(ball, box), true);
  assert.equal(overlaps({ x: 20, y: 12, radius: 5 }, ball), false);
  assert.equal(overlaps(box, { ...box, x: 10 }), false);
  assert.equal(overlaps(box, { x: 3, y: 3, width: 0, height: 2 }), false);
  assert.equal(overlaps(box, { x: 12, y: 12, radius: 2.5 }), false);
  assert.deepEqual(intersect(box, { x: 8, y: 7, width: 5, height: 10 }), {
    x: 8,
    y: 7,
    width: 2,
    height: 3,
  });
  assert.equal(intersect(box, { ...box, y: 10 }), undefined);
});

test("Animation samples a regular atlas and can hold the final frame", () => {
  assert.equal(frameAt(0, 8, 12), 0);
  assert.equal(frameAt(1, 8, 12), 4);
  assert.equal(frameAt(1, 8, 12, false), 7);
  assert.equal(frameAt(-1, 8, 12), 0);
  assert.deepEqual(atlasFrame(7, 5, 24, 16), { x: 48, y: 16, width: 24, height: 16 });
  assert.throws(() => atlasFrame(-1, 1, 1, 1));
  assert.throws(() => frameAt(0, 0, 10));
});

test("A rounded rectangular sprite still uses its rectangular collision bounds", () => {
  const sprite = { x: 10, y: 10, width: 40, height: 20, radius: 4 };
  assert.ok(overlaps(sprite, { x: 47, y: 19, radius: 1 }));
  assert.ok(overlaps({ x: 47, y: 19, radius: 1 }, sprite));
});
