import { addScaled, cross, dot, normalize, scale, subtract, type Vec3 } from "@crystal/math";
import { Builder, white } from "./builder.ts";
import { disc } from "./disc.ts";
import { grid } from "./surface.ts";
import type { Paint } from "./types.ts";
import { segments } from "./validate.ts";

type Radius = number | ((t: number) => number);

function stations(path: readonly Vec3[], radius: Radius, closed: boolean) {
  if (path.length < 2) throw new RangeError("A tube needs at least two points");
  const distances = [0];
  const directions = path.slice(1).map((point, i) => {
    const delta = subtract(point, path[i]);
    distances.push(distances[i] + Math.hypot(...delta));
    return normalize(delta);
  });
  const total = distances[path.length - 1];
  return path.map((center, i) => {
    const t = distances[i] / total;
    const r = typeof radius === "function" ? radius(t) : radius;
    if (!Number.isFinite(r) || r < 0 || (!r && i > 0 && i < path.length - 1))
      throw new RangeError("Invalid tube radius");
    const a = directions[i - 1] ?? directions[closed ? directions.length - 1 : 0];
    const b = directions[i] ?? (closed ? directions[0] : a);
    const tangent = normalize(addScaled(a, b, 1));
    return { center, t, r, tangent, distance: distances[i] };
  });
}

function frames(path: readonly Vec3[], radius: Radius, closed: boolean) {
  const points = stations(path, radius, closed);
  let last = points[0].tangent;
  let x = normalize(cross(last, Math.abs(last[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
  return points.map((point, i) => {
    const { tangent } = point;
    // Parallel transport avoids flipping the ring when the tangent crosses world up.
    const factor = -dot(x, tangent) / (1 + dot(last, tangent));
    x = normalize(addScaled(x, addScaled(last, tangent, 1), factor));
    last = tangent;
    const a = points[i - 1] ?? point,
      b = points[i + 1] ?? point;
    const slope = (b.r - a.r) / (b.distance - a.distance);
    return { ...point, x, y: cross(tangent, x), slope };
  });
}

function closeLoop(rings: ReturnType<typeof frames>) {
  const first = rings[0],
    last = rings[rings.length - 1];
  if (!first.r || Math.abs(first.r - last.r) > first.r * 1e-7)
    throw new RangeError("Closed tube radii must match");
  // Distribute the residual twist over arc length so no single span carries the seam.
  const angle = Math.atan2(dot(first.x, last.y), dot(first.x, last.x));
  for (const ring of rings) {
    const phase = angle * ring.t;
    ring.x = addScaled(scale(ring.x, Math.cos(phase)), ring.y, Math.sin(phase));
    ring.y = cross(ring.tangent, ring.x);
  }
  const prev = rings[rings.length - 2],
    next = rings[1];
  first.slope = (next.r - prev.r) / (next.distance + last.distance - prev.distance);
  rings[rings.length - 1] = { ...first, t: 1, distance: last.distance };
}

export function tube(
  path: readonly Vec3[],
  radius: Radius,
  sides = 12,
  color: Paint = white,
  capped = true,
) {
  segments(sides);
  const closed = path.length > 2 && Math.hypot(...subtract(path[0], path[path.length - 1])) < 1e-9;
  const rings = frames(path, radius, closed);
  if (closed) closeLoop(rings);
  const addCaps = capped && !closed;
  const bottom = rings[0],
    top = rings[rings.length - 1];
  const caps = addCaps ? Number(bottom.r > 0) + Number(top.r > 0) : 0;
  const out = new Builder(
    (sides + 1) * (rings.length + caps),
    sides * (2 * (rings.length - 1) + caps),
    color,
  );
  grid(out, sides, rings.length - 1, (u, _, row) => {
    const { x, y, t, tangent, r, slope, center } = rings[row];
    const angle = u === 1 ? 0 : 2 * Math.PI * u;
    const radial = addScaled(scale(x, Math.cos(angle)), y, Math.sin(angle));
    const normal = normalize(addScaled(radial, tangent, -slope));
    out.vertex(addScaled(center, radial, r), normal, u, t);
  });
  if (addCaps && bottom.r > 0) {
    const normal = scale(bottom.tangent, -1);
    disc(out, sides, bottom.center, bottom.r, bottom.x, normal);
  }
  if (addCaps && top.r > 0) disc(out, sides, top.center, top.r, top.x, top.tangent);
  return out.finish();
}
