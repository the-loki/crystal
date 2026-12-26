import type { Vec3 } from "@crystal/geometry";
import { cover, margin, offset, type Station } from "./road.ts";

type Ground = (x: number, z: number) => Vec3;
interface Node {
  p: Vec3;
  metres: number;
  load: number;
}
function circuit(path: readonly Station[], ground: Ground) {
  const nodes: Node[] = [];
  function place(station: Station, across: number, ahead: number, load: number) {
    const [x, y, z] = ground(...offset(station, across, ahead));
    const p: Vec3 = [x, y + cover(across / (station.lane + margin)), z];
    const last = nodes[nodes.length - 1];
    const step = last ? Math.hypot(x - last.p[0], p[1] - last.p[1], z - last.p[2]) : 0;
    nodes.push({ p, metres: last ? last.metres + step : 0, load });
  }
  function turn(station: Station, side: number) {
    for (let i = 1; i < 32; i++) {
      const angle = (Math.PI * i) / 32;
      const across = side * station.lane * Math.cos(angle);
      place(
        station,
        across,
        side * station.lane * Math.sin(angle),
        0.5 + 0.5 * side * Math.cos(angle),
      );
    }
  }
  for (const p of path) place(p, p.lane, 0, 1);
  turn(path[path.length - 1], 1);
  for (let i = path.length - 1; i >= 0; i--) place(path[i], -path[i].lane, 0, 0);
  turn(path[0], -1);
  place(path[0], path[0].lane, 0, 1);
  return nodes;
}

export function haulCircuit(path: readonly Station[], ground: Ground) {
  const track = circuit(path, ground);
  const n = track.length - 1;
  const length = track[n].metres;
  const directions = track.map((_, i): Vec3 => {
    const a = track[(i + n - 1) % n].p,
      b = track[(i + 1) % n].p;
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2];
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  });
  function pose(model: Float32Array, distance: number) {
    const d = distance - length * Math.floor(distance / length);
    let lo = 0,
      hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (track[mid].metres > d) hi = mid;
      else lo = mid;
    }
    const first = track[lo],
      last = track[hi];
    const v = (d - first.metres) / (last.metres - first.metres),
      u = 1 - v;
    const a = directions[lo],
      b = directions[hi];
    const x = u * a[0] + v * b[0],
      y = u * a[1] + v * b[1],
      z = u * a[2] + v * b[2];
    const horizontal = Math.sqrt(x * x + z * z),
      scale = 1 / Math.sqrt(x * x + y * y + z * z);
    const right = z / horizontal,
      side = x / horizontal;
    model[0] = right;
    model[1] = 0;
    model[2] = -side;
    model[4] = -side * y * scale;
    model[5] = horizontal * scale;
    model[6] = -right * y * scale;
    model[8] = x * scale;
    model[9] = y * scale;
    model[10] = z * scale;
    for (let j = 0; j < 3; j++) model[12 + j] = u * first.p[j] + v * last.p[j];
    model[15] = 1;
    return u * first.load + v * last.load;
  }
  return { length, pose };
}
