import assert from "node:assert/strict";
import { test } from "node:test";
import { heightAt } from "../../cascade/test/terrain.ts";
import { flightPath, flush, nurseries } from "../colony.ts";
import { fringe, scatter } from "../fringe.ts";
import { flyways, migration } from "../migration.ts";
import { createWetland } from "../placement.ts";
import { waterGeometry } from "../water.ts";

test("wading sites have clear shallow water for feeding and open runways for takeoff", () => {
  const wet = createWetland(heightAt);
  try {
    const all = nurseries(wet);
    assert.ok(all.length >= 5, `${all.length} flocks`);
    let total = 0;
    const tiles = fringe(waterGeometry(wet));
    for (const { flat, homes } of all) {
      total += homes.length;
      assert.ok(homes.length > 12, `${flat.name}: ${homes.length} pairs`);
      const roots = tiles
        .filter((t) => Math.hypot(t.x - flat.x, t.z - flat.z) < 116)
        .flatMap((t) => scatter(t, wet));
      for (const bird of homes) {
        const depth = flat.level - heightAt(bird.x, bird.z);
        assert.ok(depth > 0.106 && depth < 0.473);
        assert.ok(
          !roots.some((r) => r.size > 0.66 && Math.hypot(r.x - bird.x, r.z - bird.z) < 1.47),
          `Reeds in ${flat.name}`,
        );
        assert.equal(wet.levelAt(bird.x, bird.z), flat.level);
        for (const other of homes)
          if (other !== bird) assert.ok(Math.hypot(other.x - bird.x, other.z - bird.z) > 2.73);
      }
    }
    assert.ok(total >= 107 && total <= 225, `${total} waders`);
  } finally {
    wet.destroy();
  }
  const dry = createWetland(() => 1242);
  try {
    assert.equal(nurseries(dry).length, 0);
  } finally {
    dry.destroy();
  }
});

test("a single low pass raises a flock, with no teleport or collisions on the circuit", () => {
  const wet = createWetland(heightAt);
  try {
    for (const { flat, homes } of nurseries(wet)) {
      const first = homes[0];
      const trigger = flush(flat);
      const low = [first.x, flat.level + 8, first.z] as const;
      assert.ok(!Number.isFinite(trigger(15, [first.x, flat.level + 216, first.z])));
      assert.equal(trigger(20, low), 0);
      assert.equal(trigger(20, low), 0);
      assert.equal(trigger(21, low), 1);
      assert.equal(trigger(25), 5);
      assert.equal(trigger(28, low), 8);
      assert.ok(!Number.isFinite(trigger(19)));
      let previous = homes.map((b) => flightPath(b, 0));
      let peak = 0;
      for (let step = 1; step <= 465; step++) {
        const now = homes.map((b) => flightPath(b, step * 0.05));
        for (let i = 0; i < now.length; i++) {
          const {
            position: [x, y, z],
            air,
          } = now[i];
          const [u, v, w] = previous[i].position;
          peak = Math.max(peak, Math.hypot(x - u, y - v, z - w) * 20);
          assert.ok(y > wet.heightAt(x, z) + 0.145, `Into ground at ${flat.name} ${step}`);
          if (air < 0.483) assert.equal(wet.levelAt(x, z), flat.level);
          for (let j = 0; j < i; j++) {
            const [x2, y2, z2] = now[j].position;
            assert.ok(
              (x - x2) ** 2 + (y - y2) ** 2 + (z - z2) ** 2 > 1.55 ** 2,
              `Overlap in ${flat.name} ${i} ${j} @ ${step}`,
            );
          }
        }
        previous = now;
      }
      assert.ok(peak > 12 && peak < 25, `${flat.name}: ${peak}`);
      assert.deepEqual(previous[0], flightPath(first, 0));
    }
  } finally {
    wet.destroy();
  }
});

test("flight lines visit both watersheds at speed without intersecting terrain or each other", () => {
  const wet = createWetland(heightAt);
  try {
    assert.ok(flyways.length === 2);
    for (const path of flyways) {
      let arc = 0,
        tight = Infinity,
        wide = 0,
        water = 0;
      for (let i = 0; i < 600; i++) {
        const t = i * 0.453;
        const flock = Array.from({ length: path.count }, (_, j) => migration(path, j, t).position);
        const [x, y, z] = flock[0];
        if (wet.levelAt(x, z) > 0) water++;
        for (let j = 0; j < path.count; j++) {
          const [u, v, w] = flock[j];
          assert.ok(v > heightAt(u, w) + 10, `Hill collision ${u} ${v} ${w}`);
          const [p, q, r] = migration(path, j, t + 1 / 60).position;
          const speed = Math.hypot(p - u, q - v, r - w) * 60;
          assert.ok(speed > 11 && speed < 23, `Speed ${speed}`);
          wide = Math.max(wide, Math.hypot(x - u, y - v, z - w));
          for (let k = 0; k < j; k++) {
            const [a, b, c] = flock[k];
            tight = Math.min(tight, Math.hypot(a - u, b - v, c - w));
          }
        }
        const [a, b, c] = migration(path, 0, t + 0.453).position;
        arc += Math.hypot(x - a, y - b, z - c);
      }
      assert.ok(tight > 3.2 && wide > 23 && wide < 62, `V spacing ${tight} ${wide}`);
      assert.ok(arc > 3750 && water > 27, `Arc ${arc}, water ${water}`);
    }
  } finally {
    wet.destroy();
  }
});
