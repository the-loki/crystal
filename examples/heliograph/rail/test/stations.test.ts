import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { createRail, railColliders, railSites, trainAt } from "../index.ts";
import { cars, run } from "../traffic.ts";
import { workshop } from "./mesh.ts";
import { heightAt } from "./relief.ts";

test("Each stop has two supported platforms and sixteen guarded discharge ports over the ore cars only", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  const hulls = railColliders(heightAt);
  const inside = (p: Vec3) =>
    hulls.some((b) => !b.yaw && p.every((a, k) => Math.abs(a - b.center[k]) <= b.size[k] / 2));
  try {
    for (const [i, site] of railSites.entries()) {
      const t = i ? 220 : 54;
      const [x, y, z] = site.position;
      const center = trainAt(t, 12).position;
      assert.ok(center.every((a, k) => Math.abs(site.position[k] - a) < 0.001));
      const rows = rail.update(site.position, t, 0);
      let sunk = 0;
      g.points(rows, (p, kind) => {
        if (kind !== 2250 || Math.abs(x - p[0]) > 400) return;
        if (Math.abs(p[2] - z) < 5.47 && p[1] > y) assert.ok(p[1] > y + 10.998, "Gantry clearance");
        if (p[1] < heightAt(p[0], p[2])) sunk++;
      });
      assert.ok(sunk > 85);
      const guards = rows
        .filter((row) => row.pbr && g.materials.get(row.pbr) === 2251)
        .flatMap((row) => row.instances)
        .filter((item) => Math.abs(item.model[12] - x) < 400);
      assert.equal(guards.length, 16);
      for (const [j, kind] of cars.entries()) {
        const [u, v, w] = trainAt(t, j).position;
        assert.equal(
          guards.some(({ model }) => Math.hypot(model[12] - u, model[14] - w) < 0.01),
          kind === "ore",
        );
        assert.equal(inside([u, v + 12, w]), kind === "ore");
        if (kind === "ore") {
          for (const d of [-14, 14]) assert.ok(inside([u, v - 2, w + d]));
        }
      }
    }
  } finally {
    rail.destroy();
  }
});

test("Protected transfer heads extend only at the occupied terminal and retract before departure", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  try {
    for (const [i, site] of railSites.entries()) {
      const [x, y] = site.position;
      for (const t of [42, 46, 54, 61, 62, 218, 221, 230.6, 251, 306]) {
        const { loading, unloading, speed, fill } = run(t);
        const transfer = i ? unloading : loading;
        const rows = rail.update(site.position, t, 0);
        const machines = (n: number) =>
          rows
            .filter((r) => r.pbr && g.materials.get(r.pbr) === n)
            .flatMap((row) => row.instances)
            .filter((item) => Math.abs(item.model[12] - x) < 360);
        const heads = machines(2252);
        assert.equal(heads.length, 16);
        for (const head of heads) {
          const extension = head.model[13] - y;
          assert.ok(extension > 11.22 && extension < 15.71);
          if (speed || !transfer) assert.ok(extension > 15.45);
          if (transfer === 1) assert.ok(extension < 11.62);
        }
        const active = machines(2253);
        const flow = 4 * fill * (1 - fill);
        assert.equal(active.length, transfer === 1 && flow > 0.01 ? 16 : 0);
        for (const head of active) assert.ok(head.model[13] > y + 3 && head.model[13] < y + 8.2);
      }
    }
  } finally {
    rail.destroy();
  }
});

test("The western headframe feeds the suspended conveyor with four rotating sheaves inside the collision envelope", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  const hulls = railColliders(heightAt);
  const hit = (p: Vec3, tolerance = 0) =>
    hulls.some(
      (b) => !b.yaw && p.every((a, k) => Math.abs(a - b.center[k]) <= b.size[k] / 2 + tolerance),
    );
  const [x, y, z] = railSites[0].position;
  try {
    const view = (t: number) => rail.update([x, y + 91, z - 261], t, 0);
    const wheels = (t: number) =>
      view(t)
        .filter((r) => r.pbr && g.materials.get(r.pbr) === 2255)
        .flatMap((r) => r.instances);
    const rotors = wheels(54);
    assert.equal(rotors.length, 4);
    const positions = rotors.map((r) => r.model.slice());
    const after = wheels(55);
    for (let i = 0; i < 4; i++) {
      assert.deepEqual(after[i].model.slice(12), positions[i].slice(12));
      assert.ok(
        Math.abs(after[i].model[0] - positions[i][0]) +
          0.5 * Math.abs(after[i].model[1] - positions[i][1]) >
          0.044,
      );
    }
    let height = 0,
      sunk = 0;
    g.points(view(54), (p, kind) => {
      if (kind !== 2254 && kind !== 2255) return;
      if (p[1] < heightAt(p[0], p[2])) sunk++;
      if (kind === 2255 && !hit(p, 1.3)) assert.fail(JSON.stringify(p));
      height = Math.max(height, p[1] - y);
    });
    assert.ok(height > 160 && sunk > 15);
    assert.ok(hit([x + 196, y + 39, z]));
    assert.ok(!hit([x + 187, y + 93, z]));
  } finally {
    rail.destroy();
  }
});

test("Counterweights travel in opposed pairs inside fixed hoist shafts below the western sheaves", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  const [x, y, z] = railSites[0].position;
  const boxes = railColliders(heightAt);
  try {
    const cages = (t: number) =>
      rail
        .update([x, y + 65, z - 217], t, 0)
        .filter((row) => row.pbr && g.materials.get(row.pbr) === 2256)
        .flatMap((row) => row.instances)
        .map((item) => {
          const m = item.model;
          assert.ok(
            boxes.some(
              (b) => !b.yaw && b.center.every((v, i) => Math.abs(v - m[12 + i]) < b.size[i] / 2),
            ),
          );
          return m[13] - y;
        });
    const at = cages(4),
      later = cages(16);
    assert.equal(at.length, 4);
    assert.ok(Math.max(...at) - Math.min(...at) > 8);
    assert.ok(Math.abs(at[0] - later[0]) > 6);
    assert.ok(Math.abs(at.reduce((a, b) => a + b, 0) - later.reduce((a, b) => a + b, 0)) < 0.005);
  } finally {
    rail.destroy();
  }
});

test("The ore silos and inclined feed have ground contact and stepped collision from the pad to the crusher", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  const hulls = railColliders(heightAt);
  const [x, y, z] = railSites[0].position;
  const hit = (p: Vec3) =>
    hulls.some(
      (b) => !b.yaw && p.every((a, k) => Math.abs(a - b.center[k]) <= b.size[k] / 2 + 1.25),
    );
  try {
    let silos = 0,
      feed = 0,
      ground = 0,
      covered = 0;
    g.points(rail.update([x, y + 56, z - 389], 55, 0), (p, kind) => {
      if (kind !== 2258 && kind !== 2259) return;
      if (kind === 2258) silos++;
      else feed++;
      if (hit(p)) covered++;
      if (p[1] < heightAt(p[0], p[2])) ground++;
    });
    assert.ok(ground > 80 && silos > 300 && feed > 300);
    assert.ok(covered / (silos + feed) > 0.976, JSON.stringify({ covered, silos, feed }));
    assert.ok(hit([x + 170, y + 41, z - 122]));
    assert.ok(hit([x - 183, y + 32, z - 128]));
    assert.ok(!hit([x + 358, y + 61, z - 122]));
  } finally {
    rail.destroy();
  }
});

test("Safety rails and maintenance catwalks line both sides and stay clear of the loading lane", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  try {
    for (const {
      position: [x, y, z],
    } of railSites) {
      const lanes = [0, 0],
        upper = [0, 0];
      const rows = rail.update([x, y + 9, z + 38], 306, 0);
      g.points(rows, (p, kind) => {
        if (kind !== 2260 || Math.abs(p[0] - x) > 371) return;
        const d = Math.abs(p[2] - z),
          side = Number(p[2] > z);
        if (p[1] > y + 0.57 && p[1] < y + 1.451 && d > 26) lanes[side]++;
        if (p[1] > y + 18 && d > 19) upper[side]++;
        assert.ok(d > 8.3 || p[1] > y + 13.17);
      });
      assert.ok([...lanes, ...upper].every((n) => n > 240));
    }
  } finally {
    rail.destroy();
  }
});

test("Four swept exchange roofs recede in matched pairs and keep the space under their tips open to flight", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  const hulls = railColliders(heightAt);
  const [x, y, z] = railSites[1].position;
  const hit = (p: Vec3) =>
    hulls.some(
      (b) => !b.yaw && p.every((a, k) => Math.abs(a - b.center[k]) <= b.size[k] / 2 + 0.613),
    );
  try {
    const peaks = [0, 0, 0, 0];
    let count = 0,
      covered = 0;
    g.points(rail.update([x, y + 97, z - 111], 211, 0), (p, kind) => {
      if (kind !== 2270) return;
      const side = Number(p[0] > x);
      const tier = Math.abs(p[0] - x) > 179 ? 1 : 0;
      const b = side * 2 + tier;
      peaks[b] = Math.max(peaks[b], p[1] - y);
      count++;
      if (hit(p)) covered++;
    });
    assert.ok(count > 500 && covered / count > 0.998, JSON.stringify({ count, covered }));
    for (const s of [0, 2])
      assert.ok(peaks[s] > 74 && peaks[s] - peaks[s + 1] > 16, JSON.stringify(peaks));
    for (const a of [-266, -106, 106, 266]) assert.ok(!hit([x + a, y + 28, z - 81]));
  } finally {
    rail.destroy();
  }
});

test("The exchange has four supported unloading halls below the train and a shared ground conveyor", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  const boxes = railColliders(heightAt);
  const [x, y, z] = railSites[1].position;
  try {
    let sunk = 0,
      points = 0,
      covered = 0;
    const hit = (p: Vec3) =>
      boxes.some(
        (b) => !b.yaw && p.every((v, i) => Math.abs(v - b.center[i]) <= b.size[i] * 0.5 + 1.236),
      );
    g.points(rail.update([x, y - 66, z + 224], 222, 0), (p, k) => {
      if (k !== 2272) return;
      if (p[1] < heightAt(p[0], p[2])) sunk++;
      points++;
      if (hit(p)) covered++;
    });
    assert.ok(
      sunk > 75 && points > 450 && covered / points > 0.991,
      JSON.stringify({ sunk, points, covered }),
    );
    for (const d of [-272, -112, 112, 272]) {
      assert.ok(hit([x + d, y - 33, z + 21]));
      assert.ok(hit([x + d, y - 111, z + 2]));
    }
    assert.ok(hit([x + 192, y - 45, z + 68]));
    assert.ok(!hit([x + 87, y - 109, z + 67]));
  } finally {
    rail.destroy();
  }
});

test("Exchange lift cars descend inside the guide columns as the ore train empties", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  const [x, y, z] = railSites[1].position;
  try {
    const car = (t: number) =>
      rail
        .update([x, y - 92, z - 160], t, 0)
        .filter((row) => row.pbr && g.materials.get(row.pbr) === 2273)
        .flatMap((row) => row.instances)
        .map((item) => item.model[13]);
    const high = car(215),
      mid = car(221),
      low = car(231);
    assert.equal(high.length, 4);
    for (let i = 0; i < 4; i++)
      assert.ok(high[i] > mid[i] && mid[i] > low[i] && high[i] - low[i] > 40);
  } finally {
    rail.destroy();
  }
});

test("A circulating heat exchanger surrounds the fixed eastern beacon inside stepped tower collision", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  const boxes = railColliders(heightAt);
  const [x, y, z] = railSites[1].position;
  try {
    const view = (t: number) => rail.update([x, y + 64, z + 367], t, 0);
    const rotors = (t: number) =>
      view(t)
        .filter((row) => row.pbr && g.materials.get(row.pbr) === 2275)
        .flatMap((row) => row.instances)
        .map((item) => item.model.slice());
    const a = rotors(172),
      b = rotors(173);
    assert.equal(a.length, 1);
    assert.ok(Math.abs(a[0][0] - b[0][0]) + Math.abs(a[0][2] - b[0][2]) > 0.06);
    let count = 0,
      covered = 0,
      top = 0,
      bottom = 0;
    g.points(view(174), (p, k) => {
      if (k !== 2274 && k !== 2275) return;
      if (
        boxes.some(
          (b) => !b.yaw && p.every((v, i) => Math.abs(v - b.center[i]) < b.size[i] * 0.5 + 1.2),
        )
      )
        covered++;
      top = Math.max(top, p[1] - y);
      bottom = Math.min(bottom, p[1] - y);
      count++;
    });
    assert.ok(
      count > 1800 && covered / count > 0.99 && top > 191 && bottom < -156,
      JSON.stringify({ count, covered, top, bottom }),
    );
  } finally {
    rail.destroy();
  }
});

test("Both terminal signal bars go amber while transferring and clear before the outbound cab moves", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  try {
    for (const [i, site] of railSites.entries()) {
      const lights = (t: number) =>
        rail
          .update(site.position, t, 1)
          .filter((row) => row.pbr && g.materials.get(row.pbr) === 2262)
          .flatMap((row) => row.instances);
      const stop = lights(i ? 221 : 54);
      assert.equal(stop.length, 4);
      for (const lamp of stop) assert.ok(lamp.tint && lamp.tint[0] > lamp.tint[1]);
      const depart = lights(i ? 231 : 62);
      for (const lamp of depart) assert.ok(lamp.tint && lamp.tint[1] > lamp.tint[0]);
    }
  } finally {
    rail.destroy();
  }
});

test("Warning masts and counterweight bracing remain inside the static approach envelope", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  const hulls = railColliders(heightAt).filter((b) => !b.yaw);
  try {
    for (const { position } of railSites) {
      let count = 0;
      g.points(rail.update(position, 72, 0), (p, k) => {
        if (k !== 2263 && k !== 2257) return;
        count++;
        assert.ok(
          hulls.some((b) => b.center.every((c, i) => Math.abs(p[i] - c) < b.size[i] / 2 + 1.6)),
          JSON.stringify(p),
        );
      });
      assert.ok(count > 120);
    }
  } finally {
    rail.destroy();
  }
});
