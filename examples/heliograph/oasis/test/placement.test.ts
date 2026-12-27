import assert from "node:assert/strict";
import { test } from "node:test";
import { Memory } from "@crystal/resources";
import { heightAt as ground } from "../../cascade/test/terrain.ts";
import { itinerary, stand } from "../../survey/route.ts";
import { createWetland, lakes } from "../placement.ts";

test("a bounded fill reaches six separate basins without crossing the drainage divide", () => {
  const memory = new Memory();
  const marsh = createWetland(ground, memory);
  try {
    const counts = lakes.map(() => 0);
    const route = [stand, ...itinerary.flatMap((leg) => [...leg.path, leg.target])];
    let flooded = 0,
      clearance = Infinity;
    marsh.visit((i, x, z) => {
      const lake = lakes[i];
      counts[i]++;
      flooded++;
      assert.ok(ground(x, z) < lake.level);
      assert.equal(marsh.levelAt(x, z), lake.level);
      assert.equal(marsh.heightAt(x, z), lake.level);
      assert.equal(marsh.reliefAt(x, z), ground(x, z) - lake.level);
      assert.equal(marsh.allowsPlant(x, z, 1), false);
      for (let j = 1; j < route.length; j++) {
        const [a, , b] = route[j - 1],
          dx = route[j][0] - a,
          dz = route[j][2] - b;
        const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
        clearance = Math.min(clearance, (a + t * dx - x) ** 2 + (b + t * dz - z) ** 2);
      }
    });
    assert.equal(lakes.length, 6);
    assert.ok(counts.every((n) => n > 740) && flooded > 44000 && flooded < 48000, counts.join());
    assert.ok(clearance > 1100 ** 2, `Covers approach ${Math.sqrt(clearance)}`);
    assert.ok(memory.status().ram.used > 0 && memory.status().ram.used < 202000);
    assert.ok(memory.status().ram.peak < 1100000);
  } finally {
    marsh.destroy();
  }
  assert.equal(memory.status().count, 0);
});

test("shoreline physics follows the higher of the true terrain and the selected lake surface", () => {
  const marsh = createWetland(ground);
  try {
    for (let x = 4350; x < 9111; x += 37.79) {
      for (let z = 9720; z < 12250; z += 12.12) {
        const raw = ground(x, z);
        const water = marsh.levelAt(x, z);
        assert.equal(marsh.heightAt(x, z), water || raw);
        if (water) assert.ok(water > raw);
      }
    }
    for (const [x, z] of [
      [4500, 2800],
      [2048, 8480],
      [-10840, 7816],
      [4500, 10420],
      [11712, 12544],
    ]) {
      assert.equal(marsh.heightAt(x, z), ground(x, z));
      assert.equal(marsh.reliefAt(x, z), ground(x, z));
      assert.equal(marsh.levelAt(x, z), 0);
      assert.equal(marsh.allowsPlant(x, z, 2), true);
    }
  } finally {
    marsh.destroy();
  }
  assert.throws(() => marsh.heightAt(5200, 10890));
});

test("an open basin or failed reservation leaves no phantom water and no retained scratch storage", () => {
  for (const floor of [-8, 48, 101]) {
    const marsh = createWetland(() => floor);
    let n = 0;
    marsh.visit(() => {
      n++;
    });
    assert.equal(n, 0);
    assert.equal(marsh.heightAt(5272, 10872), floor);
    marsh.destroy();
  }
  const small = new Memory({ ram: 220000 });
  assert.throws(() => createWetland(ground, small));
  assert.equal(small.status().count, 0);
});
