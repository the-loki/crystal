import type { Optional } from "@crystal/core";
import { type Driver, gates } from "../field.ts";
import type { HudState } from "./layout.ts";

const pad = (n: number, width = 2) => String(n).padStart(width, "0");
export function clock(seconds: number) {
  const milli = Math.round(Math.max(0, seconds) * 1000);
  return `${pad(Math.floor(milli / 60000))}:${pad(Math.floor(milli / 1000) % 60)}.${pad(milli % 1000, 3)}`;
}
export function readings({ drivers, car }: HudState) {
  const me = drivers[0];
  const next = gates[me.lastGate + 1];
  const offset = next ? next[1] - me.lane : 0;
  const gear = car?.gear ?? 0;
  return {
    speed: Math.round(Math.abs(car?.speed ?? me.speed) * 3.6),
    gear: gear > 0 ? String(gear) : gear < 0 ? "R" : "N",
    rpm: Math.max(0, car?.rpm ?? 0),
    gate: next ? Math.max(0, Math.round(next[0] - me.distance)) : undefined,
    side: Math.abs(offset) < 1.43 ? "ahead" : offset > 0 ? "left" : "right",
    energy: Math.round(me.charge * 100),
  } as const;
}
export function proximity(drivers: readonly Driver[], sign: number) {
  const me = drivers[0];
  let distance = 14;
  let rival: Optional<Driver>;
  for (const candidate of drivers) {
    if ((candidate.lane - me.lane) * sign < 0.55 || candidate.done) continue;
    const delta = candidate.distance - me.distance;
    if (delta > 4 || Math.abs(delta) >= distance) continue;
    distance = Math.abs(delta);
    rival = candidate;
  }
  return rival;
}
