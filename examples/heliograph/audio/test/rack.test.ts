import assert from "node:assert/strict";
import { test } from "node:test";
import type { Playback } from "@crystal/audio";
import { initial } from "../../flight/state.ts";
import { type Output, rack, soundBed } from "../rack.ts";

function channel() {
  const played: Playback[] = [];
  const pans: number[] = [];
  const stopped: number[] = [];
  const fades: number[] = [];
  const bus: Output = {
    play(_name, options) {
      played.push(options ?? {});
      return played.length;
    },
    move(_id, value) {
      assert.equal(typeof value, "number");
      pans.push(Number(value));
      return true;
    },
    stop(id) {
      stopped.push(id);
      return true;
    },
    modulate(id, { volume }) {
      if (volume !== undefined) fades.push(volume);
      return !stopped.includes(id);
    },
  };
  return { played, pans, stopped, fades, bus };
}

test("A cut retires outgoing beds, shared layers glide, and stopping a source never leaks the stale voice", () => {
  const mixer = channel();
  const loops = rack();
  const a = { clip: "spray", volume: 0.3, rate: 1, pan: -0.93 };
  const b = { clip: "traction", volume: 0.29, rate: 0.75, pan: 0.76 };
  loops.update(mixer.bus, 0, [a]);
  assert.equal(mixer.played.length, 1);
  assert.ok(mixer.played[0].loop && mixer.played[0].fadeIn);
  loops.update(mixer.bus, 0.05, [{ ...a, pan: 0.86 }]);
  assert.ok(mixer.pans[0] > -0.93 && mixer.pans[0] < -0.3);
  loops.update(mixer.bus, 0.1, [b]);
  assert.deepEqual(mixer.stopped, [1]);
  assert.equal(mixer.played.length, 2);
  loops.pause(true);
  assert.equal(mixer.fades.at(-1), 0);
  loops.pause(false);
  mixer.stopped.push(2);
  loops.update(mixer.bus, 0.2, [b]);
  assert.equal(mixer.played.length, 3);
  loops.update(mixer.bus, 0.25, []);
  assert.deepEqual(mixer.stopped, [1, 2, 3]);
});

test("A tour hears wind and its own weather, never the parked aircraft below a distant camera", () => {
  const f = initial(0, 2, true);
  const clear = { rain: 0, sand: 0 };
  const eye = { position: [1400, 120, 4800] as const, hush: 0, velocity: [0, 0, 0] as const };
  const pilot = soundBed(f, eye, 12, clear, 0.25, false);
  assert.ok(pilot.some((v) => v.clip === "turbines" && v.volume > 0.13));
  const tour = soundBed(f, eye, 12, clear, 0.25, true);
  assert.deepEqual(
    tour.map((v) => v.clip),
    ["air"],
  );
  assert.ok(tour[0].volume > 0.06);
  const wet = soundBed(f, { ...eye, velocity: [110, 0, 0] }, 12, { ...clear, rain: 1 }, 0.72, true);
  assert.ok(wet.some((v) => v.clip === "rain" && v.volume > 0.2));
  assert.ok(wet[0].rate > tour[0].rate && wet[0].volume > tour[0].volume);
  const dark = soundBed(f, { ...eye, hush: 1 }, 12, clear, 0.25, true);
  assert.ok(dark[0].volume < tour[0].volume * 0.28);
});

test("Scenic camera velocity leaves headroom for local sources on a quiet day", () => {
  const f = initial(0, 2, true);
  const eye = { position: [1400, 11, 4800] as const, hush: 0, velocity: [110, 0, 0] as const };
  const channels = soundBed(f, eye, -2, { rain: 0, sand: 0 }, 0.31, true);
  assert.ok(channels.every((c) => c.volume < 0.116));
});
