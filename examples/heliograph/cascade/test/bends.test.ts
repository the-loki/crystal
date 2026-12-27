import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { landslides, riverBends, wetlands } from "../bends.ts";
import { cliffs } from "../falls.ts";
import { cascadeColliders } from "../index.ts";
import { heightAt } from "./terrain.ts";

test("river terraces hug both banks well upstream and downstream of the falls", () => {
  for (const site of cliffs) {
    const { mesh, model } = riverBends(site, heightAt);
    const { vertices: v, indices } = mesh;
    assert.ok(indices.every((i) => i < v.length / 12) && indices.length < 130000);
    assert.ok(v.every(Number.isFinite));
    let exposed = 0,
      up = 0,
      down = 0,
      inside = 0;
    for (let i = 0; i < v.length; i += 12) {
      const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
      const bed = heightAt(x, z);
      if (y <= bed) {
        inside++;
        continue;
      }
      assert.ok(
        v[i + 6] > 0.001 && v[i + 6] < 0.999 && v[i + 7] > 0.001 && v[i + 7] < 0.999,
        "open terrace rim",
      );
      assert.ok(bed > -2.7, `projected into channel at ${[x, y, z]}`);
      assert.ok(v[i + 4] > -0.86);
      if (x < site.x - 120) up++;
      if (x > site.x + 120) down++;
      exposed++;
    }
    assert.ok(
      inside > 600 && exposed > 2000 && up > 460 && down > 460,
      `Landforms ${[inside, exposed, up, down]}`,
    );
  }
});

test("the undercut bank continues below the waterline and its bands break into separate shelves", () => {
  for (const site of cliffs) {
    const { mesh, model } = riverBends(site, heightAt);
    const v = mesh.vertices;
    let submerged = 0,
      gaps = 0;
    for (let i = 0; i < v.length; i += 12) {
      const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
      if (y < -0.7) submerged++;
      if (v[i + 6] > 0.13 && v[i + 6] < 0.87 && v[i + 7] === 0.25 && heightAt(x, z) > y) gaps++;
    }
    assert.ok(submerged > 100 && gaps > 48, `Submerged roots: ${submerged}, shelf ends: ${gaps}`);
  }
});

test("broken banks undercut the bends on both sides without closing the navigation lane", () => {
  for (const site of cliffs) {
    const { mesh, model, stones, plants } = wetlands(site, heightAt);
    const { vertices: v, indices } = mesh;
    assert.ok(v.every(Number.isFinite) && indices.length < 129000);
    assert.ok(stones.length > 84 && stones.length < 420);
    assert.ok(plants.length > 138 && plants.length < 1600);
    let right = 0,
      left = 0,
      coves = 0;
    for (let i = 0; i < v.length; i += 12) {
      const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
      const bed = heightAt(x, z);
      if (y <= bed || y < 0) continue;
      assert.ok(
        v[i + 6] > 0.001 && v[i + 6] < 0.999 && v[i + 7] > 0.001 && v[i + 7] < 0.999,
        "Hanging shore rim",
      );
      assert.ok(bed > -11 && y < 2.4, "Deep channel covered");
      const delta = (x - site.x) * Math.cos(site.bank) + (z - site.z) * Math.sin(site.bank);
      if (delta > 0) right++;
      else left++;
    }
    for (const {
      center: [x, y, z],
      size: [, , d],
    } of stones) {
      const level = heightAt(x, z);
      if (level < 0) coves++;
      assert.ok(level >= -9.8 && y < 3.5 && d < 8);
    }
    for (const p of plants) assert.ok(p.position[1] > -0.19 && p.position[1] < 2.5);
    assert.ok(coves > 34 && right > 220 && left > 190, JSON.stringify({ right, left, coves }));
  }
});

test("cliff-foot landslides root the tall stone stacks and expose large ones to flight collision", () => {
  const boxes = cascadeColliders(heightAt);
  for (const site of cliffs) {
    const stones = landslides(site, heightAt);
    let exposed = 0,
      large = 0;
    for (const {
      center: [x, y, z],
      size: [w, h, d],
    } of stones) {
      const terrain = heightAt(x, z),
        top = y + 0.5 * h;
      assert.ok(y - 0.5 * h < terrain + 0.08, "Hovering boulder");
      assert.ok(terrain > -10 && d < 13 && w < 17);
      if (terrain < 0) exposed++;
      if (top < 3.4 || h < 3.4 || w < 3) continue;
      large++;
      assert.ok(boxes.some((b) => b.center[0] === x && b.center[2] === z));
    }
    assert.ok(exposed > 12 && large > 8 && large < 48, JSON.stringify({ large, exposed }));
  }
});
