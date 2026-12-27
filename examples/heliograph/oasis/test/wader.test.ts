import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { Memory } from "@crystal/resources";
import { recorder } from "../../cascade/test/recorder.ts";
import { heightAt } from "../../cascade/test/terrain.ts";
import { flightPath, nurseries } from "../colony.ts";
import { arm, flamingo } from "../flamingo.ts";
import { createOasis } from "../index.ts";
import { flyways, migration } from "../migration.ts";
import { createWetland } from "../placement.ts";
import { articulate } from "../pose.ts";
import { neckStride, spine } from "../spine.ts";

test("wing coverts and hooked bills keep their silhouette in both distance tiers", () => {
  for (const fine of [false, true]) {
    const pieces = flamingo(fine);
    let count = 0,
      black = 0,
      red = 0;
    for (const { vertices: v, indices: i } of pieces) {
      assert.ok(v.every(Number.isFinite) && i.every((k) => k < v.length / 12));
      count += i.length / 3;
      for (let j = 0; j < v.length; j += 12) {
        if (v[j + 8] < 0.057 && v[j + 10] < 0.093) black++;
        if (v[j + 8] > 0.68 && v[j + 9] < 0.274) red++;
      }
    }
    assert.equal(pieces.length, 11);
    assert.ok(count > (fine ? 2430 : 240) && count < (fine ? 11500 : 2200), `${count} faces`);
    assert.ok(black >= 14 && red >= 15, `primaries ${black}, coverts ${red}`);
  }
});

test("a bending neck stays joined to its head while legs step and stretch back in flight", () => {
  const wet = createWetland(heightAt);
  try {
    const bird = nurseries(wet)[0].homes[0];
    let dip = Infinity,
      tall = 0,
      rear = 0,
      high = -1,
      low = 1,
      side = 0;
    for (let j = 0; j <= 550; j++) {
      const t = j * 0.033;
      const path = flightPath(bird, t - 5);
      const { body, head, neck, legs, wings } = articulate(bird, path, t);
      for (const matrix of [body, head, ...neck, ...legs, ...wings])
        assert.ok(matrix.every(Number.isFinite));
      for (let i = 0; i < neck.length; i++) {
        const a = transformPoint(neck[i], [0, 1, 0]);
        const b = neck[i + 1] ?? head;
        assert.ok(Math.hypot(a[0] - b[12], a[1] - b[13], a[2] - b[14]) < 0.002);
      }
      if (!j || j < 132) {
        const bill = transformPoint(head, [0, -0.096, 0.184]);
        dip = Math.min(dip, bill[1] - bird.flat.level);
        tall = Math.max(tall, head[13] - bird.flat.level);
      }
      if (path.air > 0.99) {
        const [x, y, z] = transformPoint(legs[1], [0, -0.38, 0]);
        rear = Math.max(
          rear,
          (body[12] - x) * Math.sin(path.yaw) + (body[14] - z) * Math.cos(path.yaw),
        );
        assert.ok(Math.abs(y - body[13]) < 0.36);
        const [u, v, w] = transformPoint(wings[0], [-arm, 0, 0]);
        assert.ok(Math.hypot(u - wings[2][12], v - wings[2][13], w - wings[2][14]) < 0.003);
        const [a, b, c] = transformPoint(wings[2], [-0.626, 0, -0.185]);
        high = Math.max(high, b - body[13]);
        low = Math.min(low, b - body[13]);
        side = Math.max(side, Math.hypot(a - body[12], c - body[14]));
      }
    }
    assert.ok(dip < 0.052 && dip > -0.283 && tall > 0.935, `feeding ${dip} to ${tall}`);
    assert.ok(
      rear > 0.71 && side > 0.95 && high > 0.56 && low < -0.48,
      `reach ${rear}, ${side} / ${low} to ${high}`,
    );
  } finally {
    wet.destroy();
  }
});

test("the low pass has stable bird identities, ripples, wing motion and exact replay", () => {
  const wet = createWetland(heightAt);
  const memory = new Memory(),
    port = recorder(),
    stage = createOasis(port, wet, memory);
  function read(t: number, fly: boolean) {
    const rows = stage.update([6017, 72, 11885], t, fly ? [6023, 79, 11838] : undefined);
    const elements = rows
      .flatMap((r) => r.instances)
      .filter((x) => String(x.motionId).startsWith("oasis/bird/south/"));
    const ids = new Set(elements.map((x) => x.motionId));
    assert.equal(elements.length, ids.size);
    const rings = rows.filter((r) =>
      String(r.instances[0]?.motionId).startsWith("oasis/ripple/south/"),
    );
    assert.ok(rings.every((r) => r.transparent && !r.castShadow));
    return {
      limbs: elements.map((x) => x.model.slice()),
      rings: rings.reduce((n, b) => n + b.instances.length, 0),
    };
  }
  try {
    const still = read(3, false);
    assert.ok(
      port.writes.some((v) => v.length > 23000 && v.some((p) => p !== 0)),
      "No animated neck stream",
    );
    assert.ok(still.limbs.length >= 181 && still.rings >= 20);
    read(4, true);
    const jump = read(4.834, true),
      high = read(8, true);
    assert.ok(jump.limbs.length > still.limbs.length && jump.rings >= 20);
    assert.equal(high.rings, 0);
    assert.deepEqual(read(8, true), high);
    assert.deepEqual(read(3, false), still);
    const far = stage.update([6077, 1325, 11892], 8);
    assert.ok(!far.some((r) => String(r.instances[0]?.motionId).startsWith("oasis/bird/")));
  } finally {
    stage.destroy();
    wet.destroy();
  }
  assert.equal(memory.status().count, 0);
  assert.equal(port.live(), 0);
});

test("the close neck is one closed, smoothly lit tube attached to both moving endpoints", () => {
  const wet = createWetland(heightAt);
  try {
    const b = nurseries(wet)[0].homes[0];
    const { vertices: v, indices } = spine(1);
    assert.ok(indices.every((i) => i * 12 < v.length));
    for (let i = 0; i < 84; i++) {
      const pose = articulate(b, flightPath(b, i * 0.023), i * 0.09);
      const origin = [b.x, b.flat.level, b.z] as const;
      neckStride(pose, v, 0, origin);
      assert.ok(v.every(Number.isFinite));
      const per = 8 * 12;
      for (let j = 0; j < v.length; j += 12) {
        assert.ok(Math.abs(Math.hypot(v[j + 3], v[j + 4], v[j + 5]) - 1) < 0.001);
        if (j >= per) {
          const dot =
            v[j + 3] * v[j + 3 - per] + v[j + 4] * v[j + 4 - per] + v[j + 5] * v[j + 5 - per];
          assert.ok(dot > 0.586, `Crease at row ${Math.floor(j / per)}: ${dot}`);
        }
      }
      for (const [offset, mat] of [
        [0, pose.neck[0]],
        [v.length - per, pose.head],
      ] as const) {
        for (let k = 0; k < 3; k++) {
          let mid = origin[k];
          for (let j = 0; j < 8; j++) mid += v[offset + j * 12 + k] / 8;
          assert.ok(Math.abs(mid - mat[12 + k]) < 0.002);
        }
      }
    }
  } finally {
    wet.destroy();
  }
});

test("tucked primaries taper past the body and the hooked bill is one continuous surface", () => {
  const [torso, skull] = flamingo(true);
  const b = torso.vertices,
    v = skull.vertices;
  let blackTip = 0,
    chin = 0,
    wide = 0;
  for (let j = 0; j < b.length; j += 12) if (b[j + 8] < 0.052 && b[j + 2] < -0.439) blackTip++;
  for (let j = 0; j < v.length; j += 12) {
    if (v[j + 8] < 0.059 && v[j + 1] < -0.114 && v[j + 2] > 0.132) chin++;
    wide = Math.max(wide, Math.abs(v[j]));
  }
  assert.ok(
    blackTip > 15 && chin > 8 && wide < 0.072,
    `tip ${blackTip} / hook ${chin} / skull ${wide}`,
  );
});

test("wrist and primaries clear the water on the shallow run before sustained flight", () => {
  const wet = createWetland(heightAt);
  try {
    const flock = nurseries(wet)[0].homes;
    let min = Infinity;
    for (const bird of flock)
      for (let i = 0; i < 110; i++) {
        const t = i / 60;
        const path = flightPath(bird, t);
        if (!path.spread) continue;
        const pose = articulate(bird, path, 17 + t);
        for (const [i, s] of [
          [2, -1],
          [3, 1],
        ]) {
          const tip = transformPoint(pose.wings[i], [s * 0.712, -0.067, -0.218]);
          min = Math.min(min, tip[1] - bird.flat.level);
        }
      }
    assert.ok(min > 0.025 && min < 0.32, `Tip margin ${min}`);
  } finally {
    wet.destroy();
  }
});

test("alternating running footfalls leave short plumes above expanding water rings then clear", () => {
  const wet = createWetland(heightAt),
    port = recorder(),
    stage = createOasis(port, wet);
  const footfalls = (t: number) => {
    port.writes.length = 0;
    const rows = stage.update([6017, 72, 11885], t, [6023, 79, 11838]);
    const spray = rows.find((b) => b.instances[0]?.motionId === "oasis/treads");
    if (!spray) return [];
    assert.ok(spray.transparent && !spray.castShadow);
    const v = port.writes.at(-1);
    assert.ok(v);
    assert.ok(v.every(Number.isFinite));
    const cards = [];
    for (let j = 0; j < v.length; j += 48) {
      if (v[j + 8] <= 0) continue;
      const top = 72 + v[j + 37];
      cards.push([v[j + 10], top, v[j + 8]]);
    }
    return cards;
  };
  try {
    assert.deepEqual(footfalls(2), []);
    const launch = footfalls(3.17);
    const foam = launch.filter(([kind, y]) => kind < 0.5 && y > 69 && y < 69.03),
      spray = launch.filter(([kind, y]) => kind > 0.5 && y > 69.13 && y < 69.7);
    assert.ok(foam.length > 62 && spray.length > 21, `Rings ${foam.length} plumes ${spray.length}`);
    assert.deepEqual(footfalls(3.17), launch);
    assert.deepEqual(footfalls(8.52), []);
    assert.deepEqual(footfalls(2), []);
    assert.deepEqual(footfalls(3.17), launch);
  } finally {
    stage.destroy();
    wet.destroy();
  }
});

test("migrants keep articulated wings and separate motion identities as a flock passes a rookery", () => {
  const wet = createWetland(heightAt),
    port = recorder(),
    stage = createOasis(port, wet);
  try {
    for (const route of flyways)
      for (const t of [0, 47, 91, 122, 165, 219, 301]) {
        const [x, y, z] = migration(route, 0, t).position;
        const rows = stage.update([x + 5, y - 18, z - 5], t);
        const ids = rows
          .flatMap((r) => r.instances.map((i) => String(i.motionId)))
          .filter((id) => id.startsWith("oasis/bird/"));
        assert.equal(ids.length, new Set(ids).size);
        const migrants = ids.filter((id) => id.includes("/migrant/"));
        assert.equal(migrants.length, route.count * 10);
        port.writes.length = 0;
      }
  } finally {
    stage.destroy();
    wet.destroy();
  }
});

test("a spread wing overlaps at the wrist, releases its folded coverts and stretches toes aft", () => {
  for (const fine of [true, false]) {
    const meshes = flamingo(fine);
    const profile = (k: number) => {
      const v = meshes[k].vertices;
      let left = 1,
        right = -1,
        tip = 1,
        toes = 0,
        black = 0;
      for (let j = 0; j < v.length; j += 12) {
        if (v[j + 8] > 0.44 && v[j + 2] > 0.074) {
          left = Math.min(left, v[j]);
          right = Math.max(right, v[j]);
        }
        if (v[j + 8] < 0.09) black++;
        tip = Math.min(tip, v[j + 1]);
        toes = Math.max(toes, v[j + 2]);
      }
      return { left, right, tip, toes, black };
    };
    assert.ok(profile(6).right > arm + 0.009 && profile(8).left < -0.013);
    assert.ok(profile(0).black > 5 && profile(9).black === 0);
    assert.ok(profile(10).tip < -0.452 && profile(10).toes < 0.041);
  }
});
test("the dark primary roots start inside the upper and lower wing coverts", () => {
  const mesh = flamingo(true)[8],
    v = mesh.vertices,
    i = mesh.indices;
  let total = 0,
    inside = 0;
  for (let j = 0; j < v.length; j += 12) {
    if (v[j + 8] > 0.05 || v[j + 7] !== 0 || v[j] < 0.001 || v[j] > 0.47) continue;
    total++;
    let above = false,
      below = false;
    for (let k = 0; k < i.length; k += 3) {
      const a = 12 * i[k],
        b = 12 * i[k + 1],
        c = 12 * i[k + 2];
      if (v[a + 7] === 0 && v[a + 8] < 0.05) continue;
      if (v[a + 8] < 0.05 && v[b + 8] < 0.05 && v[c + 8] < 0.05) continue;
      const x = v[j] - v[a],
        z = v[j + 2] - v[a + 2];
      const u = v[b] - v[a],
        q = v[b + 2] - v[a + 2],
        w = v[c] - v[a],
        r = v[c + 2] - v[a + 2];
      const det = u * r - q * w;
      if (Math.abs(det) < 1e-9) continue;
      const m = (x * r - z * w) / det,
        n = (z * u - x * q) / det;
      if (m < 0 || n < 0 || m + n > 1) continue;
      const y = v[a + 1] * (1 - m - n) + v[b + 1] * m + v[c + 1] * n;
      if (y > v[j + 1]) above = true;
      if (y < v[j + 1]) below = true;
    }
    if (above && below) inside++;
  }
  assert.ok(total > 30 && inside >= total - 2, `Enclosed ${inside}/${total}`);
});
