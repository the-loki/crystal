import { randomStream } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import {
  cross,
  delta,
  type Edge,
  interpolate,
  plus,
  ramp,
  type Sheet,
  scale,
  unit,
} from "../wake/sheet.ts";
import type { Flash } from "./front.ts";

type Channel = { points: Vec3[]; power: number };
type Random = ReturnType<typeof randomStream>;
export const strikeCapacity = 128 + 9 * 32 + 6 * 16;

function path(random: Random, root: Vec3, end: Vec3, steps: number) {
  const points = new Array<Vec3>(steps + 1);
  points[0] = root;
  points[steps] = end;
  let radius = Math.hypot(...delta(root, end)) * 0.154;
  for (let half = steps / 2; half >= 1; half /= 2) {
    for (let i = half; i < steps; i += half * 2) {
      const center = interpolate(points[i - half], points[i + half], 0.43 + 0.14 * random());
      const angle = random() * Math.PI * 2;
      const drift = radius * (0.23 + 0.77 * random());
      points[i] = plus(center, [Math.sin(angle), random() * 0.45 - 0.225, Math.cos(angle)], drift);
    }
    radius *= 0.594;
  }
  return points;
}

function fork(random: Random, start: Vec3, length: number, power: number, steps: number): Channel {
  const angle = random() * Math.PI * 2;
  const spread = length * (0.34 + 0.88 * random());
  const end = plus(start, [Math.sin(angle) * spread, -length, Math.cos(angle) * spread]);
  return { points: path(random, start, end, steps), power };
}

export function channels({ seed, point }: Flash) {
  const random = randomStream(Math.imul(seed + 37, 123457) >>> 0);
  const root = plus(point, [
    420 * (random() - 0.5),
    Math.max(740, 2660 - point[1]),
    370 * (random() - 0.5),
  ]);
  const points = path(random, root, point, 128);
  const out: Channel[] = [{ points, power: 1 }];
  for (let i = 0; i < 9; i++) {
    const start = points[Math.floor(18 + random() * 84)];
    const length = Math.max(33, start[1] - point[1]) * (0.18 + random() * 0.68);
    const branch = fork(random, start, length, 0.23 + 0.55 * random(), 32);
    out.push(branch);
    if (i < 6)
      out.push(
        fork(
          random,
          branch.points[4 + Math.floor(20 * random())],
          length * 0.42,
          branch.power * 0.58,
          16,
        ),
      );
  }
  return out;
}

function edge(points: Vec3[], power: number, i: number, eye: Vec3): Edge {
  const last = points.length - 1;
  const v = i / last;
  const center = points[i];
  const direction = delta(points[Math.min(last, i + 1)], points[Math.max(i - 1, 0)]);
  const view = delta(eye, center);
  const side = unit(cross(view, direction), [1, 0, 0]);
  const core = power === 1;
  const width = Math.max(2.5, Math.hypot(...view) * 0.0062);
  const span = scale(side, width * (core ? 1 : 0.76 * power + 0.24) * (core ? 1 : 1 - 0.68 * v));
  const energy = core ? ramp(0, 0.16, v) : power * (1 - v * v);
  return { center, span, v, energy };
}

export function emit(sheet: Sheet, paths: Channel[], eye: Vec3) {
  for (const { points, power } of paths) {
    let a = edge(points, power, 0, eye);
    for (let i = 1; i < points.length; i++) {
      const b = edge(points, power, i, eye);
      sheet.strip(a, b, 1, power);
      a = b;
    }
  }
}
