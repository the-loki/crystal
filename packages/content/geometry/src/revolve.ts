import { assertFloat32Values, type Vec2 } from "@crystal/math";
import { Builder, white } from "./builder.ts";
import { disc } from "./disc.ts";
import { grid } from "./surface.ts";
import type { Paint } from "./types.ts";
import { positive, segments } from "./validate.ts";

type Ring = readonly [radius: number, y: number, normalRadius: number, normalY: number];

function revolve(sides: number, rings: readonly Ring[], color: Paint, capped = false) {
  segments(sides);
  const [base, y0] = rings[0],
    [top, y1] = rings[rings.length - 1];
  const caps = capped ? Number(base > 0) + Number(top > 0) : 0;
  const out = new Builder(
    (sides + 1) * (rings.length + caps),
    sides * (2 * (rings.length - 1) + caps),
    color,
  );
  grid(out, sides, rings.length - 1, (u, v, row) => {
    const [r, y, nr, ny] = rings[row];
    const angle = u === 1 ? 0 : u * 2 * Math.PI;
    const x = Math.cos(angle),
      z = -Math.sin(angle);
    out.vertex([r * x, y, r * z], [nr * x, ny, nr * z], u, v);
  });
  if (capped && base > 0) disc(out, sides, [0, y0, 0], base, [1, 0, 0], [0, -1, 0]);
  if (capped && top > 0) disc(out, sides, [0, y1, 0], top, [1, 0, 0], [0, 1, 0]);
  return out.finish();
}

export function sphere(radius = 1, sides = 32, rings = 16, color: Paint = white) {
  positive(radius, "radius");
  segments(rings, 2);
  const profile = Array.from({ length: rings + 1 }, (_, i): Ring => {
    const latitude = (i / rings - 0.5) * Math.PI;
    const horizontal = i === 0 || i === rings ? 0 : Math.cos(latitude);
    const vertical = Math.sin(latitude);
    return [radius * horizontal, radius * vertical, horizontal, vertical];
  });
  return revolve(sides, profile, color);
}

export function torus(radius = 1, tubeRadius = 0.2, sides = 48, rings = 12, color: Paint = white) {
  positive(radius, "radius");
  positive(tubeRadius, "tube radius");
  if (tubeRadius >= radius) throw new RangeError("Tube radius must be smaller than ring radius");
  segments(rings);
  const profile = Array.from({ length: rings + 1 }, (_, i): Ring => {
    const angle = i === rings ? 0 : (2 * Math.PI * i) / rings;
    const x = Math.cos(angle),
      y = Math.sin(angle);
    return [radius + tubeRadius * x, tubeRadius * y, x, y];
  });
  return revolve(sides, profile, color);
}

function profileRings(profile: readonly Vec2[]) {
  if (profile.length < 2) throw new RangeError("Expected at least two profile points");
  return profile.map((p, i): Ring => {
    assertFloat32Values(p, 2, "lathe profile");
    if (p[0] < 0) throw new RangeError("Radius must be nonnegative");
    const prev = profile[i - 1] ?? p,
      next = profile[i + 1] ?? p;
    const dr = next[0] - prev[0],
      dy = next[1] - prev[1];
    const length = Math.hypot(dr, dy);
    if (!length) throw new RangeError("Degenerate profile tangent");
    return [p[0], p[1], dy / length, -dr / length];
  });
}

export function lathe(profile: readonly Vec2[], sides = 32, color: Paint = white) {
  return revolve(sides, profileRings(profile), color);
}

export function cylinder(
  bottomRadius = 1,
  topRadius = bottomRadius,
  height = 1,
  sides = 32,
  color: Paint = white,
) {
  positive(height, "height");
  positive(bottomRadius + topRadius, "combined radii");
  const rings = profileRings([
    [bottomRadius, -height / 2],
    [topRadius, height / 2],
  ]);
  return revolve(sides, rings, color, true);
}

export function cone(radius = 1, height = 1, sides = 32, color: Paint = white) {
  return cylinder(radius, 0, height, sides, color);
}
