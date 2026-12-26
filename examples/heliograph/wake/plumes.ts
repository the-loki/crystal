import { transformPoint, type Vec3 } from "@crystal/geometry";
import { portSite } from "../port/site.ts";
import {
  type Counts,
  cross,
  delta,
  type Edge,
  type HeightAt,
  kind,
  plus,
  ramp,
  type Sheet,
  scale,
  unit,
} from "./sheet.ts";
import type { WakeVehicle } from "./track.ts";
import { paved } from "./wash.ts";

export function jets(
  sheet: Sheet,
  eye: Vec3,
  vehicle: WakeVehicle,
  nozzles: Float32Array[],
  heightAt: HeightAt,
  state: Counts,
) {
  const { boost, throttle, hover, position } = vehicle;
  const base = paved(...position) ? portSite[1] : Math.max(0, heightAt(position[0], position[2]));
  const lift = ramp(1.93, 3.6, position[1] - base);
  const power = Math.min(1, 0.52 * throttle + 0.62 * boost + 0.41 * hover * lift);
  if (power <= 0.002) return;
  for (const [side, m] of nozzles.entries()) {
    const exit = transformPoint(m, [0, 0, -1.07]);
    const axis: Vec3 = [-m[8], -m[9], -m[10]];
    const sight = unit(delta(eye, exit));
    const lateral = cross(axis, sight);
    const opening = Math.hypot(...lateral);
    const span = unit(lateral, [1, 0, 0]);
    const floor = Math.max(0, heightAt(exit[0], exit[2]));
    const length = Math.min(
      0.56 + 3.15 * power + 4.2 * boost,
      Math.max(0.21, (exit[1] - floor) / Math.max(0.001, -axis[1])),
    );
    const to = plus(exit, axis, length);
    const energy = power * ramp(0.018, 0.19, opening);
    sheet.strip(
      { center: exit, span: scale(span, 0.58), v: 0, energy },
      { center: to, span: scale(span, 0.93 + 0.24 * boost), v: 1, energy },
      kind.flame,
      side,
      boost,
    );
    const right = unit(cross([0, 1, 0], sight), [1, 0, 0]);
    const glow = 0.71 + 0.32 * power;
    sheet.card(
      plus(exit, axis, 0.14),
      scale(right, glow),
      scale(cross(sight, right), glow),
      power * (1 - 0.58 * opening),
      kind.halo,
      side,
      boost,
    );
    state.jets++;
  }
}

export function pulse(
  sheet: Sheet,
  axis: Float32Array,
  scan: number,
  heightAt: HeightAt,
  state: Counts,
) {
  if (scan <= 0) return;
  const [x, y, z] = transformPoint(axis, [0, -0.36, 0.54]);
  const gap = y - Math.max(0, heightAt(x, z));
  const distant = ramp(12, 32, gap);
  const phase = (scan * 2.85) % 1;
  const radius = 1.53 + (6.7 + 0.26 * Math.min(31, gap)) * phase;
  const width = 0.33 + 0.032 * radius;
  const opacity = ramp(0, 0.09, phase) * (1 - ramp(0.53, 1, phase)) * ramp(0, 0.043, scan);
  const n = 48;
  function at(i: number): Edge {
    const angle = (i * Math.PI * 2) / n;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const xx = x + c * radius,
      zz = z + s * radius;
    function sample(offset: number) {
      const airborne = y - 1.2 - 5.6 * phase;
      if (distant === 1) return airborne;
      const ground = Math.max(0, heightAt(xx + c * offset, zz + s * offset)) + 0.124;
      return ground + (airborne - ground) * distant;
    }
    const inner = sample(-width),
      outer = sample(width);
    return {
      center: [xx, (inner + outer) * 0.5, zz],
      span: [c * width, (outer - inner) * 0.5, s * width],
      v: i / n,
      energy: opacity,
    };
  }
  let a = at(0);
  for (let i = 1; i <= n; i++) {
    const b = at(i);
    sheet.strip(a, b, kind.scan, phase, scan);
    state.scan++;
    a = b;
  }
}
