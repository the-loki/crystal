import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { heightmap } from "@crystal/streaming/clipmap";
import { quarryHeight } from "../quarry/terrain.ts";
import { decodeRelief } from "../terrain/codec.ts";
import { limit, plateau, side } from "../terrain/layout.ts";
import { survey } from "../terrain/survey.ts";

function readSurvey() {
  const bytes = readFileSync(new URL("../assets/basin.bin.gz", import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("base64"), survey.sha256);
  assert.equal(bytes.length, survey.bytes);
  const plain = gunzipSync(bytes, { maxOutputLength: survey.unpacked });
  assert.equal(plain.length, side * side * 2);
  return heightmap({ ...plateau, values: decodeRelief(plain, side) });
}

test("the survey joins a deep central lake to a continuous canyon and keeps the instruments level", () => {
  const { heightAt, bounds } = readSurvey();
  assert.ok(bounds[0] < -6 && bounds[1] > 1850);
  assert.equal(heightAt(-8620, -5350), 65);
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    for (let r = 0; r <= 2900; r += 25) {
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      assert.equal(heightAt(1200 + x, -8750 + z), 180);
      if (r < 910) assert.ok(heightAt(4500 + x, 2800 + z) < -4);
      if (r < 2740) {
        const wx = Math.round((-8620 + x) / 8) * 8,
          wz = Math.round((-5350 + z) / 8) * 8;
        assert.ok(Math.abs(heightAt(wx, wz) - quarryHeight(wx, wz)) <= 0.032);
      }
    }
  }
  for (let x = -limit; x < 3100; x += 64) {
    let lowest = Infinity;
    for (let z = 3000; z < 12300; z += 8) lowest = Math.min(lowest, heightAt(x, z));
    assert.ok(lowest < 0, `Blocked river at ${x}, ${lowest}`);
  }
  for (let t = 0; t <= 48000; t += 24) {
    const h = heightAt(1200 + t * 0.12, -8750 - t);
    assert.ok(h < 548 + t * 0.191, `Ridge on the path of totality at ${t}`);
  }
});

test("the launch apron is flat and the ground falls away toward the lake", () => {
  const { heightAt } = readSurvey();
  for (let x = -48; x <= 48; x += 8) {
    for (let z = -48; z <= 48; z += 8) assert.equal(heightAt(2048 + x, 8480 + z), 512);
    assert.ok(heightAt(2048 + x, 8080) < 400);
  }
});

test("four-neighbour water cells connect the collection pier to the western canyon", () => {
  const { heightAt } = readSurvey();
  const width = 2601,
    height = 1276;
  const visit = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let front = 0,
    end = 0;
  function add(i: number) {
    if (visit[i]) return;
    visit[i] = 1;
    const x = (i % width) * 8 - 16000,
      z = Math.floor(i / width) * 8 + 2200;
    if (heightAt(x, z) < -0.1) queue[end++] = i;
  }
  add(75 * width + 2563);
  while (front < end) {
    const i = queue[front++],
      col = i % width;
    if (!col) return;
    add(i - 1);
    if (col + 1 < width) add(i + 1);
    if (i >= width) add(i - width);
    if (i + width < visit.length) add(i + width);
  }
  assert.fail("The lake outlet has closed");
});
