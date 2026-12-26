import { transform } from "@crystal/geometry";
import { joint } from "./joint.ts";
import type { Bone } from "./kit.ts";
import { lower } from "./landing.ts";
import { gimbal } from "./power.ts";
import { hinge, turbine } from "./wing.ts";

export interface Controls {
  time: number;
  throttle: number;
  boost: number;
  hover: number;
  bank: number;
  pitch: number;
  scan: number;
  gear: number;
}
function pair() {
  return [transform(), transform()];
}
export function rig() {
  const frames: Record<Bone, Float32Array[]> = {
    body: [transform()],
    side: pair(),
    tip: pair(),
    fan: pair(),
    nozzle: pair(),
    scanner: [transform()],
    yoke: [transform()],
    arm: [...pair(), ...pair()],
    skid: pair(),
  };
  function update(model: Float32Array, c: Controls) {
    if (model.length !== 16 || !model.every(Number.isFinite))
      throw RangeError("Invalid aircraft transform");
    if (
      ![c.time, c.pitch, c.bank, c.throttle, c.boost, c.hover, c.scan, c.gear].every(
        Number.isFinite,
      )
    )
      throw RangeError("Invalid aircraft controls");
    frames.body[0].set(model);
    const heading = 0.476 * c.scan * Math.sin(2.152 * c.time);
    const pitch = 0.037 + 0.386 * c.scan - 0.236 * Math.sin(c.pitch);
    joint(frames.yoke[0], model, 1, heading, 0, -0.338 - 0.431 * c.scan, 4.05);
    joint(frames.scanner[0], frames.yoke[0], 0, pitch);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const base = frames.side[i];
      base.set(model);
      for (let k = 0; k < 3; k++) base[k] *= side;
      lower(base, frames.arm, frames.skid[i], i, c.gear);
      const fold =
        0.687 * c.hover -
        0.094 * c.boost +
        side * 0.26 * Math.sin(c.bank) -
        0.09 * Math.sin(c.pitch);
      const co = 1 - Math.cos(fold),
        sn = Math.sin(fold);
      joint(
        frames.tip[i],
        base,
        2,
        fold,
        hinge[0] * co + hinge[1] * sn,
        hinge[1] * co - hinge[0] * sn,
      );
      joint(
        frames.fan[i],
        base,
        1,
        c.time * 11.76 + 0.154 * c.hover,
        turbine[0],
        turbine[1],
        turbine[2],
      );
      const trim = 0.135 * Math.sin(c.pitch) + side * 0.136 * Math.sin(c.bank);
      joint(frames.nozzle[i], base, 0, trim - 1.376 * c.hover, gimbal[0], gimbal[1], gimbal[2]);
    }
  }
  return { frames, update };
}
