import type { Vec3 } from "@crystal/renderer";
import { trackPosition } from "../road.ts";
import { Build, iron, ivory, shade, stone, tag } from "./build.ts";
import { piazza } from "./piazza.ts";
import { boroughs } from "./plan.ts";
import { terracePoint as site, terrace } from "./terrain.ts";

function strip(b: Build, d: number, e: number, u: number, v: number, h: number, color: Vec3) {
  if (v < u) {
    strip(b, d, e, v, u, h, color);
    return;
  }
  b.quad(site(d, u, h), site(e, u, h), site(d, v, h), site(e, v, h), color, tag.paving);
}
function wall(
  b: Build,
  d: number,
  e: number,
  lane: number,
  bottom: number,
  height: number,
  sign: number,
) {
  const a = sign < 0 ? e : d,
    c = sign < 0 ? d : e;
  b.quad(
    site(a, lane, bottom),
    site(c, lane, bottom),
    site(a, lane, height),
    site(c, lane, height),
    stone,
    tag.stone,
  );
}
function banks(b: Build, d: number, e: number, row: number) {
  const edge = 24.35 + 16 * row;
  wall(b, d, e, edge, -0.83, 7.282, 1);
  const from = edge + 3.16;
  b.quad(
    site(d, edge, 7.282),
    site(e, edge, 7.282),
    site(d, from, 0.32),
    site(e, from, 0.32),
    ivory,
    tag.paving,
  );
  strip(b, d, e, from, from + 2.648, 0.11, stone);
}

function stair(b: Build, center: number, width: number) {
  const from = 14.01,
    to = 25.83;
  const count = 43;
  const top = terrace(center, 34.73) + 1.047;
  const point = (s: number, t: number, k: number, lift = 0): Vec3 => {
    const d = center + s * width * 0.5;
    const [x, , z] = trackPosition(d, k);
    const y = terrace(d, from) + 0.152;
    return [x, y + (top - y) * t + lift, z];
  };
  for (let i = 0; i < count; i++) {
    const t = i / count,
      v = (i + 1) / count;
    const u = from + (to - from) * t,
      r = from + (to - from) * v;
    b.quad(point(-1, t, u), point(1, t, u), point(-1, v, u), point(1, v, u), stone, tag.stone);
    b.quad(point(-1, v, u), point(1, v, u), point(-1, v, r), point(1, v, r), ivory, tag.paving);
    for (const sign of [-1, 1]) {
      b.quad(
        point(sign, t, u, -9),
        point(sign, t, r, -9),
        point(sign, v, u, 0.28),
        point(sign, v, r, 0.28),
        stone,
        tag.stone,
      );
      const inner = sign * 0.946;
      b.quad(
        point(sign, v, u, 0.28),
        point(inner, v, u, 0.28),
        point(sign, v, r, 0.28),
        point(inner, v, r, 0.28),
        ivory,
        tag.marble,
      );
      b.quad(
        point(inner, v, u),
        point(inner, v, r),
        point(inner, v, u, 0.28),
        point(inner, v, r, 0.28),
        stone,
        tag.marble,
      );
    }
    for (const offset of [-0.93, 0, 0.93]) {
      const h = offset ? 1.18 : 0.96;
      b.beam(point(offset, t, u, h), point(offset, v, r, h), 0.063, iron, tag.iron);
      if (i % 3 === 0) b.beam(point(offset, t, u), point(offset, t, u, h), 0.059, iron, tag.iron);
    }
  }
  b.quad(
    point(-1, 1, to),
    point(1, 1, to),
    point(-1, 1, 30.33),
    point(1, 1, 30.33),
    ivory,
    tag.paving,
  );
  for (const sign of [-1, 1]) {
    b.quad(
      point(sign, 1, to, -4),
      point(sign, 1, 30.33, -4),
      point(sign, 1, to),
      point(sign, 1, 30.33),
      stone,
      tag.stone,
    );
  }
}

export function streets(region: number) {
  const b = new Build(1);
  const { start, end, rows } = boroughs[region];
  for (let d = start; d < end; d += 2) {
    const e = Math.min(end, d + 2);
    for (const side of [-1, 1]) {
      strip(b, d, e, 10 * side, side * 13.731, 0.135, shade(ivory, 0.856));
      wall(b, d, e, 10 * side, -0.194, 0.135, side);
      strip(b, d, e, 10 * side, 10.258 * side, 0.154, ivory);
    }
    for (let row = 0; row < rows - 1; row++) {
      if (region === 1 && row === 0 && d >= 984 && d < 996) continue;
      banks(b, d, e, row);
    }
    if (region === 1 && d >= 954 && d < 1020) strip(b, d, e, 13.71, 23.785, 0.108, ivory);
  }
  if (region === 1) {
    stair(b, 990, 12);
    piazza(b);
  }
  return b.finish();
}
