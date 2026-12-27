import assert from "node:assert/strict";
import { test } from "node:test";
import { World } from "@crystal/core";
import { camera } from "@crystal/geometry";
import { landscape } from "../../flight/terrain.ts";
import { flyways, migration } from "../../oasis/migration.ts";
import { createWetland } from "../../oasis/placement.ts";
import { period, trainAt } from "../../rail/traffic.ts";
import { stationHulls } from "../../stations.ts";
import { outcrops } from "../../terrain/rocks.ts";
import { heightAt } from "../../traffic/test/field.ts";
import { shotAt, views } from "../views.ts";

test("All tour cameras stay clear of the terrain and produce a finite origin at any aspect", () => {
  assert.equal(views.length, 23);
  assert.ok(views.some((v) => v.id === "narrows"));
  assert.ok(views.some((v) => v.id === "market"));
  assert.equal(new Set(views.map((v) => v.id)).size, views.length);
  for (const view of views) {
    assert.ok(view.title.length && view.feature.length);
    assert.ok(Number.isInteger(view.frames) && view.frames >= 240);
    for (let i = 0; i <= view.frames; i += 6) {
      const shot = shotAt(view.id, i, i / 60, 16 / 9);
      const [x, y, z] = shot.position;
      const clearance = y - Math.max(heightAt(x, z), 0);
      assert.ok(clearance > 0.9, `${view.id} at ${i} is only ${clearance} metres above terrain`);
      assert.ok(camera(shot).viewProjection.every(Number.isFinite));
    }
    const portrait = shotAt(view.id, 0, 0, 0.52);
    assert.ok(portrait.fovY > shotAt(view.id, 0, 0, 1.8).fovY);
    assert.ok(camera(portrait).viewProjection.every(Number.isFinite));
  }
});

test("Tour paths are clear of the same buildings and cliffs as a chase camera", () => {
  const wetland = createWetland(heightAt);
  const colliders = [
    ...stationHulls(heightAt, wetland),
    ...outcrops(heightAt, wetland.allowsPlant),
  ];
  const terrain = landscape(new World(), {
    heightAt: wetland.heightAt,
    levelAt: wetland.levelAt,
    colliders,
  });
  try {
    for (const v of views) {
      let previous = shotAt(v.id, 0, 0, 1.8).position;
      for (let i = 1; i <= v.frames; i++) {
        const eye = shotAt(v.id, i, i / 60, 1.8).position;
        assert.equal(terrain.sight(previous, eye), 1, `${v.id} frame ${i}`);
        previous = eye;
      }
    }
    const freight = views.find((v) => v.id === "freight");
    assert.ok(freight);
    for (let frame = 0; frame <= freight.frames; frame += 30) {
      let eye = shotAt("freight", frame, 0, 1.8).position;
      for (let t = 0.5; t < period; t += 0.5) {
        const next = shotAt("freight", frame, t, 1.8).position;
        assert.equal(terrain.sight(eye, next), 1, `freight frame ${frame}, train second ${t}`);
        eye = next;
      }
    }
  } finally {
    terrain.dispose();
    wetland.destroy();
  }
});

test("The summit radar stays in the centre third of the weather camera", () => {
  for (let i = 0; i <= 660; i += 6) {
    const { viewProjection: m } = camera(shotAt("weather", i, i / 60, 1.8));
    const row = (k: number) => m[k] * 12884 + m[k + 4] * 1966 - m[k + 8] * 1578 + m[k + 12];
    assert.ok(
      row(3) > 0 && Math.abs(row(0)) < row(3) / 3 && Math.abs(row(1)) < row(3) / 3,
      `frame ${i}`,
    );
  }
});

test("The rail camera can hold its framing while real train time advances", () => {
  const a = shotAt("freight", 120, 306, 1.7);
  const b = shotAt("freight", 120, 307, 1.7);
  assert.ok(Math.abs(a.target[0] - b.target[0]) > 20);
  for (const seconds of [0, 54, 106, 122, 223, 299, 310]) {
    const shot = shotAt("freight", 120, seconds, 1.7);
    const { position } = trainAt(seconds);
    const t = shot.target;
    assert.ok(Math.hypot(t[0] - position[0], t[1] - position[1], t[2] - position[2]) < 25);
  }
});

test("A moving wildlife shot keeps the lead bird inside the frame for an entire orbit", () => {
  const route = flyways[0];
  const view = views.find((x) => x.id === "migration");
  assert.ok(view);
  const period = (2 * Math.PI) / route.rate;
  for (let t = 0; t < period; t += 1.2) {
    const at = migration(route, 0, t).position;
    for (let i = 0; i <= view.frames; i += 45) {
      const shot = shotAt(view.id, i, t, 16 / 9);
      const m = camera(shot).viewProjection;
      const row = (r: number) => at[0] * m[r] + at[1] * m[r + 4] + at[2] * m[r + 8] + m[r + 12];
      assert.ok(
        row(3) > 2.8 && Math.abs(row(0) / row(3)) < 0.8 && Math.abs(row(1) / row(3)) < 0.76,
      );
      const [x, y, z] = shot.position;
      assert.ok(y - heightAt(x, z) > 4);
      for (let b = 0; b < route.count; b++) {
        const [u, v, w] = migration(route, b, t).position;
        assert.ok(Math.hypot(x - u, y - v, z - w) > 1.8, JSON.stringify({ t, i, b }));
      }
    }
  }
});
