import { strict as assert } from "node:assert";
import { test } from "node:test";
import { assertDistinctFaces } from "../../test/faces.ts";
import { eye, heightAt, inspect } from "./field.ts";

test("A suspended high crossing spans all three arms without narrowing the river", () => {
  const { build, points } = inspect();
  const span = build();
  const peaks = [0, 0];
  const foundations = [0, 0];
  let west = Infinity,
    east = -Infinity;
  points(span.update(eye, 0, 0, eye), ([x, y, z]) => {
    const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
    const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
    if (Math.abs(v) > 53) return;
    const side = Number(u > 0);
    if (y > 444 && y < 485) {
      west = Math.min(west, u);
      east = Math.max(east, u);
    }
    if (Math.abs(u) < 232) assert.ok(y > 399);
    if (Math.abs(Math.abs(u) - 480) < 52) {
      peaks[side] = Math.max(peaks[side], y);
      if (y < heightAt(x, z)) foundations[side]++;
    }
    if (Math.abs(v) < 12 && Math.abs(u) < 735) assert.ok(y < 502 || y > 594);
  });
  assert.ok(peaks.every((y) => y > 676 && y < 832));
  assert.ok(foundations.every((n) => n > 16));
  assert.ok(west < -749 && east > 749);
  span.destroy();
});

test("Mountain views release local detail, including a failed partial construction", () => {
  for (const limit of [1, Infinity]) {
    const { build, meshes, paints } = inspect(limit);
    if (limit === 1) assert.throws(build, /mesh limit/);
    else {
      const span = build();
      const rows = span.update(eye, 2, 1, eye);
      assert.ok(rows.length > 1);
      assert.equal(span.update([12000, 120, 12501], 22, 1, eye).length, 0);
      span.destroy();
      span.destroy();
      assert.equal(rows.length, 0);
      assert.throws(() => span.update(eye, 2, 1, eye), /released/);
    }
    assert.equal(meshes.size + paints.size, 0);
  }
});

test("The side spans terminate on shore and the main cables support every deck panel", () => {
  const { build, points } = inspect();
  const span = build();
  const low = [Infinity, Infinity],
    high = [0, 0],
    panels = [new Set<number>(), new Set<number>()];
  points(span.update(eye, 12, 1, eye), ([x, y, z]) => {
    const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
    const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
    if (Math.abs(v) < 20 || Math.abs(v) > 34) return;
    const side = Number(v > 0);
    if (Math.abs(u) < 9 && y > 509) low[side] = Math.min(low[side], y);
    if (Math.abs(Math.abs(u) - 480) < 3) high[side] = Math.max(high[side], y);
    if (Math.abs(u) < 438 && Math.abs(v) > 25 && y > 475 && y < 510)
      panels[side].add(Math.round(u / 16));
  });
  for (const k of [0, 1]) {
    assert.ok(low[k] > 524 && low[k] < 581);
    assert.ok(high[k] > 681);
    assert.ok(panels[k].size >= 53);
  }
  span.destroy();
});

test("Rail and road decks have separate tunnel entries tied into both hillsides", () => {
  const { build, points } = inspect();
  const span = build();
  const faces = [0, 0],
    sills = [0, 0];
  points(span.update(eye, 5, 1, eye), ([x, y, z], id) => {
    if (id !== 1700) return;
    const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
    const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
    if (Math.abs(u) < 705) return;
    const i = Number(u > 0);
    if (Math.abs(u) > 795 && Math.abs(v) < 25 && y < heightAt(x, z)) sills[i]++;
    if (Math.abs(v) < 29 && Math.abs(u) < 789 && y > 497) faces[i]++;
    if (Math.abs(u) > 721 && Math.abs(u) < 750 && Math.abs(v) > 3 && Math.abs(v) < 16) {
      assert.ok(y < 481 || y > 481.9);
      assert.ok(y < 486 || y > 493);
      assert.ok(y < 457 || y > 464);
    }
  });
  for (const i of [0, 1]) {
    assert.ok(faces[i] > 7);
    assert.ok(sills[i] > 10);
  }
  span.destroy();
});

test("Tower access galleries, weather masts and saddle assemblies retain a clear air lane", () => {
  const { build, points } = inspect();
  const span = build();
  function detail(x: number) {
    const ends = [0, 0];
    let highest = 0;
    points(span.update([x, 477, 6392], 15, 1, eye), ([x, y, z]) => {
      const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
      const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
      if (Math.abs(Math.abs(u) - 480) > 68 || y <= 520 || Math.abs(v) > 77) return;
      if (y < 594) assert.ok(Math.abs(v) > 16);
      if (y > 666) ends[Number(u > 0)]++;
      highest = Math.max(highest, y);
    });
    return { ends, highest };
  }
  const near = detail(-7800),
    far = detail(290);
  assert.ok(near.highest > 728 && far.highest === near.highest);
  for (let i = 0; i < 2; i++) assert.ok(near.ends[i] > far.ends[i] + 1000);
  span.destroy();
});

test("Both rail beds, the road median and edge balustrades run between the abutments", () => {
  const { build, points } = inspect();
  const span = build();
  const track = [new Set<number>(), new Set<number>()],
    edge = new Set<number>();
  let spine = 0;
  const foot = Array.from({ length: 4 }, (): number[][] => []);
  points(span.update(eye, 2, 1, eye), ([x, y, z]) => {
    const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
    const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
    if (Math.abs(u) > 719 && y > 455.59 && y < 456.1 && Math.abs(v) > 5 && Math.abs(v) < 14)
      track[Number(v > 0)].add(Math.round(Math.abs(v)));
    if (Math.abs(u) > 705 && Math.abs(v) < 1.6 && y > 482.5 && y < 484.45) spine++;
    if (Math.abs(u) < 713 && Math.abs(v) > 20 && Math.abs(v) < 24 && y > 483 && y < 496)
      edge.add(Math.round(u / 40));
    if (y < 127 && Math.abs(Math.abs(u) - 480) < 44 && Math.abs(v) > 17 && Math.abs(v) < 78) {
      foot[Number(u > 0) * 2 + Number(v > 0)].push([y, heightAt(x, z)]);
    }
  });
  for (const samples of foot) {
    const bottom = Math.min(...samples.map((p) => p[0]));
    assert.ok(samples.length > 15);
    for (const [y, h] of samples) if (y === bottom) assert.ok(y < h);
  }
  assert.ok(spine > 3);
  assert.ok(track.every((s) => s.size >= 2));
  assert.ok(edge.size > 25);
  span.destroy();
});

test("The surveyed crossing stays within its mesh budget and gives a repeatable antenna pose from a distant approach", () => {
  const { build, meshes, paints } = inspect();
  const span = build();
  const raw = [...meshes.values()].reduce(
    (sum, mesh) => sum + mesh.vertices.byteLength + mesh.indices.byteLength,
    0,
  );
  assert.ok(raw < 6 * 1024 ** 2);
  const shot = (x: number, z: number) => {
    const rows = span.update([x, 411, z], 22, 0.79, eye);
    const dish = rows.find((row) => row.pbr && paints.get(row.pbr) === 1705);
    assert.ok(dish);
    return { size: rows.length, m: dish.instances[0].model.slice() };
  };
  const far = shot(101, 6392),
    near = shot(-7710, 6361);
  assert.ok(far.size < near.size && near.size <= 40);
  assert.deepEqual(far.m, near.m);
  span.destroy();
});

test("Bridge bearings, suspension sockets and station panels have distinct depths", () => {
  const { build, meshes } = inspect();
  const span = build();
  try {
    for (const data of meshes.values()) assertDistinctFaces(data);
  } finally {
    span.destroy();
  }
});
