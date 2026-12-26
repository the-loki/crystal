import assert from "node:assert/strict";
import { test } from "node:test";
import { BudgetError, Memory } from "@crystal/resources";
import { clips } from "../clips.ts";
import { track } from "../instrument.ts";
import type { CueKind, Layer } from "../mix.ts";
import { layer, rate, shot } from "../synthesis.ts";

function rms(a: Float32Array) {
  return Math.sqrt(a.reduce((sum, v) => sum + v * v, 0) / a.length);
}
function check(data: Float32Array) {
  assert.ok(data.every((x) => Math.abs(x) < 0.96));
  assert.ok(Math.abs(data.reduce((s, v) => s + v, 0) / data.length) < 0.004);
  const slope = rms(data.subarray(1).map((v, i) => v - data[i]));
  assert.ok(Math.abs(data[0] - data[data.length - 1]) < 0.009 + 3.4 * slope);
}

test("music stems share a bar grid, stay deterministic and loop without discontinuity", () => {
  const ids: Layer[] = ["temple", "reed", "battle", "fury"];
  for (const name of ids) {
    const track = layer(name, 0);
    assert.deepEqual(track, layer(name, 0));
    check(track);
    assert.equal(track.length % (2.5 * rate), 0);
    assert.ok(rms(track) > 0.084 && rms(track) < 0.265);
  }
});
test("stereo rainfall and waterfall have decorrelated, balanced channels", () => {
  for (const id of ["rain", "falls", "temple"] as const) {
    const left = layer(id, 0),
      right = layer(id, 1);
    check(left);
    check(right);
    assert.ok(Math.abs(rms(left) - rms(right)) < 0.015);
    assert.ok(rms(left.map((v, i) => v - right[i])) > 0.043);
  }
});

test("three strikes, the parry and the storm have distinct attacks and tails", () => {
  const ids: CueKind[] = [
    "slash1",
    "slash2",
    "slash3",
    "parry",
    "storm",
    "lightning",
    "slam",
    "thunder",
  ];
  const sounds = ids.map((id) => shot(id));
  const times = new Set<number>();
  for (const sound of sounds) {
    check(sound);
    assert.ok(rms(sound) > 0.045);
    assert.ok(rms(sound.subarray(-240)) < 0.018);
    times.add(sound.length);
  }
  assert.ok(times.size >= 6);
  assert.ok(sounds[sounds.length - 1].length > 3 * rate);
});

test("small budgets fail before allocating any PCM", () => {
  const memory = new Memory({ ram: 1024 ** 2 });
  assert.throws(() => clips(memory), BudgetError);
  assert.equal(memory.usage().ram.peak, 0);
});

test("a continuous tone has the same reflected amplitude on both sides of the loop", () => {
  const room = track(2, 7);
  room.data.fill(0.1);
  room.room(0.05, 0.35, true);
  const diff = Math.abs(room.data[0] - room.data[rate * 2 - 1]);
  assert.ok(diff < 0.0001, String(diff));
});

test("short loops warm up an entire delay line without losing the signal", () => {
  const room = track(0.2, 7);
  room.data.fill(0.1);
  room.room(0.05, 0.35, true);
  assert.ok(room.data.every((v) => Math.abs(v - 0.1 / 0.65) < 0.0001));
});
