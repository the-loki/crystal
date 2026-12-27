import assert from "node:assert/strict";
import { test } from "node:test";
import { assertDistinctFaces } from "../../test/faces.ts";
import { createRail, railSurfaceWGSL } from "../index.ts";
import { railPoint } from "../line.ts";
import { workshop } from "./mesh.ts";
import { heightAt } from "./relief.ts";

test("The complete viaduct has a clear underslung arch, sunk piers and joined rails", () => {
  const { renderer, meshes, materials, points } = workshop();
  const rail = createRail(renderer, heightAt);
  const eye = railPoint(2048);
  try {
    assert.match(railSurfaceWGSL, /materialVariant/);
    const layers = rail.update(eye, 306, 0);
    const count = rail.inspect();
    assert.ok(count.instances > 40 && count.triangles > 4500);
    assert.ok(count.meshes === meshes.size);
    const ids = layers.map((b) => b.revision);
    assert.deepEqual(
      rail.update(eye, 306, 0).map((b) => b.revision),
      ids,
    );
    let buried = 0,
      west = 0,
      east = 0,
      near = 0;
    points(layers, (p, n) => {
      if (n !== 2200) return;
      if (p[1] < heightAt(p[0], p[2])) buried++;
      if (p[0] < -5750) west++;
      if (p[0] > -451) east++;
      if (Math.hypot(eye[0] - p[0], eye[2] - p[2]) < 10) {
        if (Math.abs(p[1] - 445) < 0.01) near++;
        assert.ok(p[1] > 405, "The underside of the arch blocks the approach");
      }
    });
    assert.ok(
      buried > 120 && west > 0 && east > 0 && near > 0,
      JSON.stringify({ buried, west, east, near }),
    );
    assert.equal(rail.update([15800, 5600, 15800], 0, 0).length, 0);
    assert.equal(rail.inspect().triangles, 0);
    assert.equal(rail.lights().length, 0);
    assert.throws(() => rail.update([0, 0, NaN], 1, 0), RangeError);
    assert.throws(() => rail.update(eye, 0, 1.1), RangeError);
  } finally {
    rail.destroy();
  }
  assert.equal(meshes.size + materials.size, 0);
  assert.equal(rail.inspect().bytes, 0);
  assert.throws(() => rail.update(eye, 0, 0), /released/);
  rail.destroy();
});

test("A failed viaduct build releases the partially uploaded geometry", () => {
  const { renderer, meshes, materials } = workshop(3);
  assert.throws(() => createRail(renderer, heightAt), /allowance/);
  assert.equal(meshes.size + materials.size, 0);
});

test("The maintenance rail and clips stay off the rolling stock and drop out beyond inspection distance", () => {
  const { renderer, points } = workshop();
  const rail = createRail(renderer, heightAt);
  try {
    const close = rail.update([-5440, 447, -6656], 0, 0);
    let ties = 0,
      guard = 0;
    points(close, (p, kind) => {
      if (kind !== 2201 || p[0] < -5610 || p[0] > -5340) return;
      if (p[1] > 445) {
        assert.ok(Math.abs(p[2] + 6656) > 5.4);
        guard++;
      } else if (Math.abs(p[2] + 6656) < 3.5) {
        assert.ok(p[1] <= 444.87, "A plate clips through a running rail");
        ties++;
      }
    });
    assert.ok(ties > 300 && guard > 200);
    let far = 0;
    points(rail.update([-5440, 2550, -6656], 0, 0), (p, n) => {
      if (n === 2201 && p[1] > 440) far++;
    });
    assert.equal(far, 0);
  } finally {
    rail.destroy();
  }
});

test("Running heads are supported by narrow webs, flared feet and four tie clamps clear of the wheel path", () => {
  const { renderer, points } = workshop();
  const rail = createRail(renderer, heightAt);
  try {
    const cross = new Set<number>();
    let bolts = 0,
      spine = 0;
    points(rail.update([-5448, 445, -6656], 0, 0), ([x, y, z], kind, layer) => {
      if (x < -5520 || x > -5410) return;
      const lateral = Math.abs(z + 6656);
      if (kind === 2200 && y > 444.6 && lateral > 1.9 && lateral < 2.6) {
        cross.add(Math.round(Math.abs(lateral - 2.25) * 100));
      }
      if (kind === 2201 && layer === 8 && lateral > 1.72 && lateral < 2.81 && y > 444.83) bolts++;
      if (kind === 2200 && lateral < 0.9 && y > 444.74) spine++;
    });
    assert.ok(cross.size >= 4 && Math.min(...cross) < 10 && Math.max(...cross) > 29);
    assert.ok(bolts > 100 && spine > 5);
  } finally {
    rail.destroy();
  }
});

test("Both arch ribs bear on wider shoes and share cross bracing under the crown", () => {
  const { renderer, points } = workshop();
  const rail = createRail(renderer, heightAt);
  try {
    const bearings = [0, 0];
    let ribs = 0;
    const posts = [railPoint(1888), railPoint(2208)];
    const eye = railPoint(2048);
    points(rail.update(eye, 30, 0), (p, kind) => {
      if (kind !== 2202) return;
      for (let i = 0; i < 2; i++) {
        const anchor = posts[i];
        if (
          p[1] > 361 &&
          p[1] < 373 &&
          Math.hypot(p[0] - anchor[0], p[2] - anchor[2]) > 9 &&
          Math.hypot(p[0] - anchor[0], p[2] - anchor[2]) < 15
        )
          bearings[i]++;
      }
      if (Math.hypot(p[0] - eye[0], p[2] - eye[2]) < 7 && p[1] > 423 && p[1] < 430) ribs++;
    });
    assert.ok(
      bearings.every((n) => n > 80),
      JSON.stringify(bearings),
    );
    assert.ok(ribs > 8);
  } finally {
    rail.destroy();
  }
});

test("Both terminal models and rolling stock keep differently painted panels at distinct depths", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  try {
    for (const mesh of g.meshes.values()) assertDistinctFaces(mesh, 0.1);
  } finally {
    rail.destroy();
  }
});
