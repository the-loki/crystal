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
