import assert from "node:assert/strict";
import { test } from "node:test";
import { multiply, transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance } from "@crystal/renderer";
import { createRail, railTraffic, trainAt } from "../index.ts";
import { railFrame } from "../line.ts";
import { cars, run } from "../traffic.ts";
import { workshop } from "./mesh.ts";
import { heightAt } from "./relief.ts";

function matching(g: ReturnType<typeof workshop>, rows: readonly Batch[], kind: number) {
  return rows.filter((r) => r.pbr && g.materials.get(r.pbr) === kind);
}
function pose(rows: readonly Batch[], matrix: Float32Array) {
  for (const row of rows)
    for (const item of row.instances) {
      if (item.model.every((v, i) => Math.abs(v - matrix[i]) < 0.001)) return { item, row };
    }
  throw Error("No rendered wagon at the physics pose");
}

test("All 25 moving cars share stable identities with the route and fit inside the collision envelope", () => {
  const g = workshop();
  const train = createRail(g.renderer, heightAt);
  const known: Instance[] = [];
  try {
    for (const t of [123, 306, 55, 220, 123]) {
      const [x, y, z] = trainAt(t, 12).position;
      const rows = train.update([x, y + 48, z], t, 0);
      for (const [i, kind] of cars.entries()) {
        const id = { cab: 2210, power: 2211, ore: 2212, tank: 2213 }[kind];
        const route = railTraffic[i];
        const { position, rotation } = route.at(t);
        const { item, row } = pose(matching(g, rows, id), transform(position, rotation));
        assert.equal(row.revision, undefined);
        if (known[i]) assert.equal(item, known[i]);
        else known.push(item);
        const v = g.meshes.get(row.mesh)?.vertices;
        assert.ok(v && v.length > 48 * 12);
        for (let j = 0; j < v.length; j += 12) {
          const p: Vec3 = [v[j], v[j + 1], v[j + 2]];
          if (
            !route.hulls.some((b) =>
              p.every((value, k) => Math.abs(value - b.center[k]) <= b.size[k] / 2 + 0.25),
            )
          )
            assert.fail(JSON.stringify({ kind, p }));
        }
      }
    }
    assert.equal(known.length, 25);
  } finally {
    train.destroy();
  }
});

test("Bogies follow the curve independently and their rolling wheelsets reverse and stop on the railheads", () => {
  const g = workshop();
  const train = createRail(g.renderer, heightAt);
  try {
    for (const t of [53, 109.5, 306.25, 220]) {
      const center = 12;
      const [x, y, z] = trainAt(t, center).position;
      const rows = train.update([x, y + 4, z], t, 0);
      const { head } = run(t);
      for (const d of [-9.7, 9.7]) {
        const metres = head - center * 32 + d;
        const { position, rotation } = railFrame(metres);
        const truck = pose(matching(g, rows, 2215), transform(position, rotation));
        const wheels = matching(g, rows, 2216);
        for (const offset of [-2.18, 0, 2.18]) {
          const frame = railFrame(metres + offset);
          const model = transform(frame.position, frame.rotation);
          const target = multiply(model, transform([0, 0.86, 0], [head / 0.86, 0, 0]));
          const rim = pose(wheels, target);
          assert.notEqual(rim.item, truck.item);
          const v = g.meshes.get(rim.row.mesh)?.vertices;
          assert.ok(v);
          const treads = new Set<number>();
          for (let i = 0; i < v.length; i += 12) {
            if (
              Math.abs(Math.hypot(v[i + 1], v[i + 2]) - 0.86) < 0.0001 &&
              Math.abs(Math.abs(v[i]) - 2.25) < 0.28
            )
              treads.add(Math.sign(v[i]));
          }
          assert.equal(treads.size, 2);
        }
      }
      const [u, v, w] = trainAt(t, 0).position;
      const distant = train.update([u, v + 352, w], t, 0);
      assert.equal(matching(g, distant, 2216).length, 0);
    }
  } finally {
    train.destroy();
  }
});

test("White headlamps and red markers swap ends on departure and dim out of eclipse", () => {
  const g = workshop();
  const train = createRail(g.renderer, heightAt);
  try {
    for (const t of [128, 305, 62, 220]) {
      for (const i of [0, 24]) {
        const { position, rotation } = trainAt(t, i);
        const lamps = (darkness: number) =>
          pose(
            matching(g, train.update(position, t, darkness), 2219),
            transform(position, rotation),
          ).item;
        const lit = lamps(1);
        const color = lit.tint;
        assert.ok(color);
        assert.equal(color[2] > color[0], run(t).eastbound === (i === 0));
        const night = lit.emissive ?? 0;
        assert.ok(night > (lamps(0).emissive ?? 0));
      }
    }
  } finally {
    train.destroy();
  }
});

test("Ten powered cooling fans keep running at a standstill and stay registered to the roof", () => {
  const g = workshop();
  const train = createRail(g.renderer, heightAt);
  const fanCount = (t: number) => {
    const [x, y, z] = trainAt(t, 12).position;
    return matching(g, train.update([x, y + 18, z], t, 0), 2221).flatMap((row) => row.instances);
  };
  try {
    const frames = fanCount(52);
    assert.equal(frames.length, 10);
    const first = Array.from(frames[0].model);
    const [x, y, z] = trainAt(52).position;
    assert.ok(Math.abs(first[13] - y) > 9.12 && Math.abs(first[13] - y) < 9.58);
    assert.ok(Math.hypot(first[12] - x, first[14] - z) < 12);
    const next = fanCount(52.25);
    assert.deepEqual(first.slice(12), Array.from(next[0].model.slice(12)));
    assert.ok(
      Math.abs(first[0] - next[0].model[0]) > 0.015 ||
        Math.abs(first[8] - next[0].model[8]) > 0.015,
    );
    const far = train.update([x, y + 1625, z], 52, 0);
    assert.equal(matching(g, far, 2221).length, 0);
  } finally {
    train.destroy();
  }
});

test("Moving service panels carry metre-scale local marks that stay attached on grades", () => {
  const g = workshop();
  const train = createRail(g.renderer, heightAt);
  try {
    for (const time of [53, 138, 306]) {
      for (const [i, kind] of [
        [0, 2224],
        [12, 2225],
      ]) {
        const { position, rotation } = trainAt(time, i);
        const rows = train.update(position, time, 0);
        const { row } = pose(matching(g, rows, kind), transform(position, rotation));
        const v = g.meshes.get(row.mesh)?.vertices;
        assert.ok(v);
        let left = 0,
          right = 0;
        for (let n = 0; n < v.length; n += 12) {
          assert.ok(Math.abs(v[n]) < 4.23);
          if (v[n] < -3.6) left++;
          if (v[n] > 3.6) right++;
          if (Math.abs(v[n + 3]) > 0.92) {
            assert.ok(Math.abs(v[n + 6] - v[n + 2]) < 0.0001);
            assert.ok(Math.abs(v[n + 7] - v[n + 1]) < 0.0001);
          }
        }
        assert.ok(left > 260 && right > 260);
      }
    }
  } finally {
    train.destroy();
  }
});

test("A chamfered nose panel uses one vertical coordinate across the rim and the slope", () => {
  const g = workshop();
  const train = createRail(g.renderer, heightAt);
  try {
    const { position, rotation } = trainAt(124);
    const { row } = pose(
      matching(g, train.update(position, 124, 0), 2210),
      transform(position, rotation),
    );
    const v = g.meshes.get(row.mesh)?.vertices;
    assert.ok(v);
    let checked = 0;
    for (let i = 0; i < v.length; i += 12) {
      if (v[i + 2] > 11.45 && v[i + 1] > 3.42 && v[i + 1] < 6.147 && Math.abs(v[i + 4]) < 0.908) {
        assert.equal(v[i + 7], v[i + 1]);
        checked++;
      }
    }
    assert.ok(checked > 50);
  } finally {
    train.destroy();
  }
});

test("The ore lies inside each sloped hopper and recedes below its rim at the exchange", () => {
  const g = workshop();
  const train = createRail(g.renderer, heightAt);
  try {
    const level = (t: number, index: number) => {
      const { position } = trainAt(t, index);
      const piles = matching(g, train.update(position, t, 0), 2230);
      if (!run(t).fill) {
        assert.equal(piles.length, 0);
        return 0;
      }
      let selected = 0,
        level = 0;
      for (const row of piles)
        for (const item of row.instances) {
          const m = item.model;
          if (Math.hypot(m[12] - position[0], m[14] - position[2]) > 0.64) continue;
          selected++;
          const v = g.meshes.get(row.mesh)?.vertices;
          assert.ok(v);
          for (let j = 0; j < v.length; j += 12) {
            const h = m[13] + m[5] * v[j + 1] - position[1];
            level = Math.max(level, h);
            assert.ok(h > 2.94 && h <= 8.444);
            assert.ok(Math.abs(v[j]) * Math.hypot(m[0], m[2]) < 3.577);
            assert.ok(Math.abs(v[j + 2]) * Math.hypot(m[8], m[10]) < 14.267);
          }
        }
      assert.equal(selected, 1);
      return level;
    };
    for (const i of [2, 9, 15, 22]) {
      assert.equal(level(46, i), 0);
      const mid = level(54, i);
      assert.ok(mid > 5 && mid < 6.82);
      const full = level(62, i);
      assert.ok(full > 7.91);
      assert.ok(level(220, i) < full);
      assert.equal(level(251, i), 0);
      assert.equal(level(306, i), 0);
    }
  } finally {
    train.destroy();
  }
});

test("Ore serials stay unique and fixed to their cars; broken rock drops out at cruising altitude", () => {
  const g = workshop();
  const train = createRail(g.renderer, heightAt);
  try {
    const observed = new Set<number>();
    for (const [i, kind] of cars.entries()) {
      if (kind !== "ore") continue;
      const { position, rotation } = trainAt(132, i);
      const rows = train.update(position, 132, 0);
      const id = pose(matching(g, rows, 2231), transform(position, rotation)).item.tint?.[2] ?? 0;
      assert.ok(id > 0 && id < 1);
      observed.add(id);
      assert.equal(matching(g, rows, 2232).length, 1);
      const [x, y, z] = position;
      const far = train.update([x, y + 600, z], 132, 0);
      assert.equal(matching(g, far, 2232).length, 0);
    }
    assert.equal(observed.size, 16);
  } finally {
    train.destroy();
  }
});

test("Curved tanks have continuous side lettering coordinates and saddles on both retaining bands", () => {
  const g = workshop();
  const train = createRail(g.renderer, heightAt);
  try {
    const { position, rotation } = trainAt(141, 6);
    const rows = train.update(position, 141, 0);
    const find = (kind: number) => {
      const { row } = pose(matching(g, rows, kind), transform(position, rotation));
      const v = g.meshes.get(row.mesh)?.vertices;
      assert.ok(v);
      return v;
    };
    const wall = find(2213);
    let low = Infinity,
      high = -Infinity;
    for (let n = 0; n < wall.length; n += 12) {
      if (Math.abs(wall[n + 5]) > 0.24 || Math.abs(wall[n + 2]) > 12) continue;
      const uv = wall[n + 7];
      low = Math.min(low, uv);
      high = Math.max(high, uv);
    }
    assert.ok(high - low > 9.7);
    const mounts = find(2228);
    for (const s of [-1, 1]) {
      let base = 0,
        side = 0;
      for (let n = 0; n < mounts.length; n += 12) {
        assert.ok(Math.abs(mounts[n]) < 3.786);
        if (Math.abs(mounts[n + 2] - s * 6.31) > 1.263) continue;
        if (mounts[n + 1] < 2.55) base++;
        if (Math.abs(mounts[n]) > 2.56 && mounts[n + 1] > 3.67) side++;
      }
      assert.ok(base > 8 && side > 8);
    }
  } finally {
    train.destroy();
  }
});

test("A forward beam tracks whichever cab leads and station lighting stays inside the local light budget", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  try {
    for (const t of [53, 118, 221, 306]) {
      const i = run(t).eastbound ? 0 : 24;
      const { position, rotation } = trainAt(t, i);
      const m = transform(position, rotation);
      const [x, y, z] = position;
      rail.update([x, y + 43, z], t, 0);
      assert.equal(rail.lights().length, 0);
      rail.update([x, y + 43, z], t, 1);
      const lamps = rail.lights();
      assert.ok(lamps.length >= 2 && lamps.length <= 16);
      assert.ok(lamps.every((l) => l.radius > 0 && l.intensity > 0 && l.intensity < 17000));
      assert.ok(
        lamps.some(
          (l) =>
            l.type === "spot" &&
            l.color[2] > l.color[0] &&
            Math.hypot(l.position[0] - x, l.position[2] - z) < 16.7 &&
            m[8] * l.direction[0] + m[10] * l.direction[2] > 0.92,
        ),
      );
    }
    rail.update([13000, 5660, 13000], 302, 1);
    assert.equal(rail.lights().length, 0);
    rail.update(trainAt(309, 24).position, 309, 1);
  } finally {
    rail.destroy();
  }
  assert.equal(rail.lights().length, 0);
});

test("Reflection emitters are composed only of lamps, never serials, steelwork or moving ore", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  try {
    for (const t of [54, 221, 306]) {
      const rows = rail.update(trainAt(t, 2).position, t, 1);
      let count = 0;
      for (const row of rows) {
        if (!row.instances.some((v) => (v.emissive ?? 0) > 0)) continue;
        const mesh = g.meshes.get(row.mesh);
        assert.ok(mesh);
        for (let j = 11; j < mesh.vertices.length; j += 12) assert.equal(mesh.vertices[j], 0.5);
        count++;
      }
      assert.ok(count > 0);
    }
  } finally {
    rail.destroy();
  }
});
