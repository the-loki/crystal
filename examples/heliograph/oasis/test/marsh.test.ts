import assert from "node:assert/strict";
import { test } from "node:test";
import { Memory } from "@crystal/resources";
import { recorder } from "../../cascade/test/recorder.ts";
import { heightAt } from "../../cascade/test/terrain.ts";
import { fringe, scatter } from "../fringe.ts";
import { createOasis } from "../index.ts";
import { createWetland, lakes } from "../placement.ts";
import { waterGeometry } from "../water.ts";

test("salt, depth and bank slope select distinct communities without deep-water roots", () => {
  const wet = createWetland(heightAt);
  try {
    const tiles = fringe(waterGeometry(wet));
    const seen = new Set<number>(),
      counts = new Map<string, number>();
    let salt = 0,
      wetReeds = 0,
      cellBytes = 0;
    for (const t of tiles) {
      const roots = scatter(t, wet);
      cellBytes += t.cells.byteLength;
      if (!seen.size || t.cells.length > 40) assert.deepEqual(roots, scatter(t, wet));
      for (const { x, y, z, id, kind, lake, size, span } of roots) {
        assert.ok(!seen.has(id));
        seen.add(id);
        assert.ok(size > 0.18 && size < 4.7 && span > 0.77 && span < 6.7);
        assert.ok(Math.abs(y - heightAt(x, z)) < 0.22);
        assert.ok(y - size * 0.196 < heightAt(x, z), "Tuft above bare ground");
        assert.ok(Math.abs(t.x - x) < 37 && Math.abs(t.z - z) < 37);
        assert.ok(y - lakes[lake].level > -0.873);
        if (lakes[lake].salt > 0.67) {
          salt++;
          assert.equal(kind, "glasswort");
        }
        if (kind === "reed" && wet.levelAt(x, z)) wetReeds++;
        counts.set(kind, 1 + (counts.get(kind) ?? 0));
      }
    }
    assert.ok(seen.size > 24500 && seen.size < 119000, `plants ${seen.size}`);
    assert.ok(cellBytes < 110000, `cell index ${cellBytes}`);
    for (const kind of ["reed", "sedge", "meadow", "scrub", "glasswort"])
      assert.ok((counts.get(kind) ?? 0) > 490, `${kind}: ${counts.get(kind)}`);
    assert.ok(salt > 850 && wetReeds > 470, `${salt} salt tufts, ${wetReeds} wet reeds`);
  } finally {
    wet.destroy();
  }
});

test("shore mesh carries a low-frequency growth mask even above foliage LOD", () => {
  const wet = createWetland(heightAt);
  try {
    for (const { shore } of waterGeometry(wet)) {
      let fertile = 0,
        barren = 0;
      const v = shore.vertices;
      for (let i = 0; i < v.length; i += 12) {
        assert.ok(v[i + 11] >= 0 && v[i + 11] <= 1);
        if (v[i + 10] === 0) assert.equal(v[i + 11], 0);
        if (v[i + 11] > 0.35) fertile++;
        if (v[i + 11] < 0.08) barren++;
      }
      assert.ok(fertile > 37 && barren > 380, `${fertile} fertile / ${barren} bare`);
    }
  } finally {
    wet.destroy();
  }
});

test("tidal vegetation streams in a moving window and keeps shadows stable through downwash", () => {
  const wet = createWetland(heightAt);
  const memory = new Memory(),
    port = recorder();
  const stage = createOasis(port, wet, memory);
  const eye = [6024, 75, 11856] as const;
  const sample = (time: number, craft?: readonly [number, number, number]) => {
    const rows = stage.update(eye, time, craft, 0.77);
    const visible = rows.filter((b) => String(b.instances[0]?.motionId).startsWith("oasis/rush/"));
    const shadow = rows.filter((b) => b.shadowOnly && typeof b.instances[0]?.motionId === "number");
    return {
      items: visible.flatMap((b) => b.instances.map(({ motionId, model }) => [motionId, ...model])),
      shadow: shadow.map((b) => b.revision),
    };
  };
  try {
    const steady = memory.status().ram.used;
    const a = sample(21),
      loaded = memory.status().ram.used;
    assert.ok(a.items.length > 1400 && a.items.length <= 6200, `${a.items.length} patches`);
    assert.ok(
      a.shadow.length > 1 && loaded > steady + 76800 && loaded < 1900000,
      `${loaded} bytes`,
    );
    const b = sample(21, [6024, 72, 11856]);
    assert.notDeepEqual(a.items, b.items);
    assert.deepEqual(a.shadow, b.shadow);
    assert.deepEqual(a.items, sample(21).items);
    assert.notDeepEqual(a.items, sample(21.44).items);
    stage.update([6024, 3410, 11856], 22);
    assert.equal(memory.status().ram.used, steady);
    assert.deepEqual(a.items, sample(21).items);
    stage.update([-16000, 71, 8100], 23);
    assert.equal(memory.status().ram.used, steady);
  } finally {
    stage.destroy();
    wet.destroy();
  }
  assert.equal(memory.status().count, 0);
  assert.equal(port.live(), 0);
});
test("foliage yields to memory pressure then resumes when the reservation clears", () => {
  const wet = createWetland(heightAt),
    memory = new Memory({ ram: 2900000 });
  const stage = createOasis(recorder(), wet, memory);
  const lease = memory.reserve("Other draws", {
    ram: memory.status().ram.limit - memory.status().ram.used - 6400,
  });
  const frames = () =>
    stage
      .update([6024, 75, 11856], 1)
      .filter((b) => String(b.instances[0]?.motionId).startsWith("oasis/rush/"))
      .reduce((n, b) => n + b.instances.length, 0);
  try {
    const low = frames();
    lease.release();
    const recovered = frames();
    assert.ok(low < 120 && recovered > 1400, `${low} -> ${recovered}`);
  } finally {
    lease.release();
    stage.destroy();
    wet.destroy();
  }
  assert.equal(memory.status().count, 0);
});

test("seeking the same position restores the same low reeds and shadow coverage", () => {
  const wet = createWetland(heightAt),
    stage = createOasis(recorder(), wet);
  try {
    const snapshots = (x: number) =>
      stage
        .update([x, 74, 11854], 13)
        .filter((b) => b.shadowOnly && typeof b.instances[0]?.motionId === "number")
        .map((b) => b.instances.map((r) => Number(r.motionId)).sort((a, b) => a - b));
    const a = snapshots(6026);
    assert.ok(a.length > 2);
    snapshots(14991);
    snapshots(6012);
    const b = snapshots(6026);
    assert.deepEqual(
      b.map((r) => r.length),
      a.map((r) => r.length),
    );
    assert.deepEqual(a, b);
  } finally {
    stage.destroy();
    wet.destroy();
  }
});

test("the outer tile ring allocates only tall species but retains every visible patch", () => {
  const wet = createWetland(heightAt);
  const memory = new Memory();
  const stage = createOasis(recorder(), wet, memory);
  try {
    const roots = fringe(waterGeometry(wet)).flatMap((tile) => scatter(tile, wet));
    const ranges = { reed: 207, sedge: 151, glasswort: 113, meadow: 102, scrub: 205 };
    const steady = memory.status().ram.used;
    for (const x of [6012.117, 6024, 6035.999, 6141.03, 6220.01, 6024]) {
      const eye = [x, 74, 11856] as const;
      const found = stage
        .update(eye, 12)
        .flatMap((b) => b.instances.map((i) => i.motionId))
        .filter((id) => String(id).startsWith("oasis/rush/"))
        .sort();
      const expected = roots
        .filter(
          (r) =>
            Math.hypot(r.x - x, r.y - 74, r.z - 11856) < ranges[r.kind] * (0.699 + 0.299 * r.tint),
        )
        .map((r) => `oasis/rush/${r.id}`)
        .sort();
      assert.equal(found.length, expected.length);
      assert.deepEqual(found, expected);
      if (x === 6024) assert.ok(memory.status().ram.used - steady < 1250000);
    }
  } finally {
    stage.destroy();
    wet.destroy();
  }
});
