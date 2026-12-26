import { strict as assert } from "node:assert";
import { test } from "node:test";
import { allowsRock, outcrops } from "../../terrain/rocks.ts";
import { createTraffic } from "../index.ts";
import { heightAt, inspect } from "./field.ts";

test("Way stations and sounding buoys skip reserved ground, the dune strip and exposed rock", () => {
  const { renderer, paints } = inspect();
  const traffic = createTraffic(renderer, heightAt, allowsRock);
  const rocks = outcrops(heightAt);
  let camp = 0,
    buoy = 0;
  const positions = new Set<string>();
  for (const eye of [
    [-9800, 1110, -630],
    [13641, 440, 9502],
    [-5291, 712, 6601],
    [-2646, 442, -6867],
    [6620, 64, 1821],
    [3814, 36, 5484],
    [5177, 50, 1197],
    [1300, 82, 3927],
  ] as const) {
    for (const group of traffic.update(eye, 13, 1, eye, 0)) {
      if (!group.pbr) continue;
      const id = paints.get(group.pbr);
      if (id !== 2015 && id !== 2016) continue;
      for (const item of group.instances) {
        const x = item.model[12],
          z = item.model[14],
          key = `${x}/${z}`;
        if (positions.has(key)) continue;
        positions.add(key);
        assert.ok(x < 9400 || z < 9900);
        const r = id === 2015 ? 83 : 19;
        assert.ok(allowsRock(x, z, r));
        if (id === 2015) {
          assert.ok(heightAt(x, z) > 2 && Math.abs(item.model[13] - heightAt(x, z)) < 0.01);
          for (const {
            center: [u, , v],
            size,
          } of rocks)
            assert.ok(Math.hypot(x - u, z - v) > r + size[0] * 0.68);
          camp++;
        } else {
          assert.ok(heightAt(x, z) < -2.5);
          buoy++;
        }
      }
    }
  }
  assert.ok(camp >= 4 && buoy >= 6);
  traffic.destroy();
  const restricted = createTraffic(renderer, heightAt, () => false);
  for (const id of paints.values()) assert.ok(id !== 2015 && id !== 2016);
  restricted.destroy();
});

test("Only the local worklights and nearby aircraft illuminate the visible sector, then release on shutdown", () => {
  const { build } = inspect();
  const traffic = build();
  const read = (site: readonly [number, number, number], eclipse: number) => {
    traffic.update(site, 12, 0.75, site, eclipse);
    const lamps = traffic.lights();
    assert.ok(lamps.length <= 24);
    for (const lamp of lamps)
      assert.ok(
        lamp.intensity > 0 &&
          lamp.position.every(Number.isFinite) &&
          Math.hypot(
            lamp.position[0] - site[0],
            lamp.position[1] - site[1],
            lamp.position[2] - site[2],
          ) < 2640,
      );
    return lamps.reduce((s, q) => s + q.intensity, 0);
  };
  for (const site of [
    [-1024, 376, 2680],
    [-2456, 378, -4416],
    [8224, 158, -2016],
    [5872, 155, 7224],
    [3220, 42, 5520],
    [-10008, 1030, -592],
  ] as const) {
    const day = read(site, 0),
      night = read(site, 1);
    assert.ok(day > 0 && night > day * 1.6);
  }
  assert.equal(read([-14000, 5500, 13000], 1), 0);
  read([8224, 158, -2016], 1);
  traffic.destroy();
  assert.equal(traffic.lights().length, 0);
});

test("The starting runway retains the airship silhouette without streaming every remote bolt and fan", () => {
  const { build, paints, meshes } = inspect();
  const traffic = build();
  const view = (eye: readonly [number, number, number]) => {
    const rows = traffic.update(eye, 12, 1, eye, 0);
    let hull = 0,
      triangles = 0;
    for (const row of rows) {
      const data = meshes.get(row.mesh);
      assert.ok(data);
      const count = (data.indices.length / 3) * row.instances.length;
      if (row.pbr && paints.get(row.pbr) === 2000) hull += count;
      triangles += count;
    }
    return { hull, triangles, draws: rows.length };
  };
  const runway = view([2048, 536, 8310]);
  const close = view([-1024, 376, 2680]);
  const far = view([-15300, 4400, 13900]);
  assert.ok(
    runway.hull > 500 && runway.hull < 4000 && runway.triangles < 55000 && runway.draws < 16,
  );
  assert.ok(close.hull > 16000 && close.triangles < 178000);
  assert.equal(far.draws, 0);
  let bytes = 0;
  for (const data of meshes.values()) bytes += data.vertices.byteLength + data.indices.byteLength;
  assert.ok(bytes < 10 * 1024 ** 2);
  traffic.destroy();
});

test("A malformed replay packet leaves the last valid frame intact", () => {
  const { build } = inspect();
  const traffic = build();
  const eye = [2048, 743, 7614] as const;
  const batch = traffic.update(eye, 16, 0.5, eye, 0);
  const row = batch.map((r) => r.revision);
  for (const [time, active, eclipse] of [
    [NaN, 0, 0],
    [1, 3.2, 0.2],
    [20, 0.2, -0.2],
  ]) {
    assert.throws(() => traffic.update(eye, time, active, eye, eclipse), /traffic/i);
  }
  assert.throws(() => traffic.update([1, NaN, 2], 14, 0.7, eye, 0), /traffic/i);
  assert.throws(() => traffic.update(eye, 2, 0.4, [Infinity, 0, 1], 0), /traffic/i);
  assert.ok(row.length > 0);
  assert.deepEqual(
    batch.map((r) => r.revision),
    row,
  );
  traffic.destroy();
});
