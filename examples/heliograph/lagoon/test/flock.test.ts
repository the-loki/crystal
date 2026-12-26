import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { transform } from "@crystal/geometry";
import type { Vec3 } from "@crystal/renderer";
import { heightmap } from "@crystal/streaming/clipmap";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { lagoonColliders } from "../colliders.ts";
import { activeFlocks, flight, formations } from "../flock.ts";
import { boatAt } from "../patrol.ts";

const clear: Vec3 = [0, 6000, 0];
const delta = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test("waterfowl travel in staggered formations with the breast pointing along the flight path", () => {
  for (const line of formations) {
    for (let t = 0; t < 360; t += 0.47) {
      const flock: Vec3[] = [];
      for (let index = 0; index < line.count; index++) {
        const { position, rotation } = flight(line, index, t, clear);
        const next = flight(line, index, t + 0.01, clear).position;
        const speed = delta(next, position) * 100;
        assert.ok(speed > 6.5 && speed < 22, `Bad speed ${speed}`);
        const m = transform(position, rotation);
        const along =
          (next[0] - position[0]) * m[8] +
          (next[1] - position[1]) * m[9] +
          (next[2] - position[2]) * m[10];
        assert.ok((100 * along) / speed > 0.949, "A bird drifted sideways through a bend");
        assert.ok(
          flock.every((other) => delta(position, other) > 3.04),
          "Wingtip strike within the formation",
        );
        flock.push(position);
        assert.ok(position[1] > 0.95 && position[1] < 38);
        if (position[2] > 2660 && position[2] < 4000)
          assert.ok(Math.abs(position[0] - 4500) > 136, "A flock entered the channel");
      }
    }
  }
});

test("the lead pelican alternates beating with a glide that rolls down the line", () => {
  const line = formations[0];
  let beats = 0,
    glides = 0,
    active = 0;
  let last = flight(line, 0, 0, clear);
  for (let f = 1; f <= 60 * 26; f++) {
    const t = f / 60;
    const lead = flight(line, 0, t, clear);
    const next = flight(line, 1, t + 0.23, clear);
    if (lead.flap > 0.95) {
      active++;
      if (last.shoulder < 0.1 && lead.shoulder >= 0.1) beats++;
    }
    if (lead.flap < 0.05) glides++;
    assert.ok(Math.abs(lead.flap - next.flap) < 0.24);
    assert.ok(Math.abs(lead.shoulder - last.shoulder) < 0.25);
    last = lead;
  }
  assert.ok(glides > 260 && active > 600);
  assert.ok((beats / active) * 60 > 2.2 && (beats / active) * 60 < 3.4);
});

test("the escort trails the launch, passes its beam and rises above the pilot", () => {
  const line = formations[0];
  let behind = 0,
    ahead = 0;
  for (let t = 0; t < 168; t += 0.17) {
    const { position: boat, rotation } = boatAt(t);
    const m = transform(boat, rotation);
    for (let i = 0; i < line.count; i++) {
      const bird = flight(line, i, t, clear);
      const distance = delta(bird.position, boat);
      assert.ok(distance > 7, "A pelican hit the instrument mast");
      if (i > 0) continue;
      const local = (bird.position[0] - boat[0]) * m[8] + (bird.position[2] - boat[2]) * m[10];
      if (local < -20 && local > -73 && bird.position[1] < 5) behind++;
      if (local > 2 && bird.position[1] > 6) ahead++;
    }
  }
  assert.ok(behind > 50 && ahead > 50);
  const start = flight(line, 0, 18, clear);
  const scatter = flight(line, 0, 18, start.position);
  assert.ok(scatter.position[1] > start.position[1] + 11);
  assert.deepEqual(flight(line, 0, 18, clear), start);
});

test("flight paths are admitted only over open water", () => {
  assert.equal(activeFlocks(() => 18).length, 0);
  assert.equal(activeFlocks(() => -6).length, formations.length);
});

test("all six routes clear the basin, piers and cables along the whole flight corridor", async () => {
  const bytes = gunzipSync(await readFile(new URL("../../assets/basin.bin.gz", import.meta.url)));
  const { heightAt } = heightmap({ ...plateau, values: decodeRelief(bytes, side) });
  assert.deepEqual(activeFlocks(heightAt), formations);
  const station = lagoonColliders();
  for (const line of formations) {
    for (const {
      center: [x, , z],
      size: [w, , d],
    } of station) {
      const distance = Math.abs(Math.hypot(x - line.x, z - line.z) - line.radius);
      assert.ok(
        distance > 44 + Math.hypot(w, d) / 2,
        `Route ${line.id} too close to a fixed obstacle`,
      );
    }
  }
});
