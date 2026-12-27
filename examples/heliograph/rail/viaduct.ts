import {
  type Color,
  surface,
  transform,
  transformPoint,
  type Vec2,
  type Vec3,
} from "@crystal/geometry";
import { railFrame, railLength, railPoint } from "./line.ts";
import {
  across,
  amber,
  basalt,
  chalk,
  drive,
  Frame,
  girderWeb,
  iron,
  oxblood,
  polish,
  saffron,
  sand,
  sides,
  sleeperBed,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import { archCenter, archDrop, archRadius, piers } from "./supports.ts";
import { walkway } from "./walkway.ts";
import type { Yard } from "./yard.ts";

function trackModel(metres: number) {
  const { position, rotation } = railFrame(metres);
  return transform(position, rotation);
}

function section(f: Frame, start: number, end: number, drop = (_: number) => 0) {
  const n = Math.ceil((end - start) / 8);
  const samples = Array.from({ length: n + 1 }, (_, i) => {
    const d = Math.min(end, start + i * 8);
    const m = trackModel(d);
    m[13] -= drop(d);
    return m;
  });
  function girder(points: Vec2[], colors: Color[]) {
    const profile = points.map(([x, y]) => samples.map((m) => transformPoint(m, [x, y, 0])));
    for (let i = 0; i < points.length; i++) {
      const a = profile[i],
        b = profile[(i + 1) % points.length];
      const mesh = surface(
        n,
        1,
        (u, v) => (v ? b : a)[Math.round(u * n)],
        colors[i % colors.length],
      );
      for (let j = 6; j < mesh.vertices.length; j += 12)
        mesh.vertices[j] = Math.min(end, start + mesh.vertices[j] * n * 8);
      f.add(mesh);
    }
  }
  return girder;
}

function heads(yard: Yard, start: number, end: number) {
  const f = new Frame();
  const girder = section(f, start, end);
  for (const side of sides) {
    const c = 2.25 * side;
    girder(
      [
        [c - 0.193, 0],
        [c + 0.193, 0],
        [c + 0.172, -0.138],
        [c + 0.084, -0.182],
        [c + 0.317, -0.361],
        [c - 0.317, -0.361],
        [c - 0.084, -0.182],
        [c - 0.172, -0.138],
      ],
      [polish, zinc, steel, iron, steel, iron, steel, zinc],
    );
  }
  girder(
    [
      [-0.682, -0.247],
      [0.682, -0.247],
      [0.672, -0.498],
      [-0.672, -0.498],
    ],
    [drive, iron, steel, iron],
  );

  yard.add(f.finish(), undefined, {
    center: railPoint((start + end) / 2),
    range: 629 + (end - start) / 2,
    shadow: false,
  });
}

function track(yard: Yard) {
  const f = new Frame();
  const girder = section(f, 0, railLength);
  girder(
    [
      [-7.54, -0.86],
      [7.54, -0.86],
      [7.54, -2.27],
      [5.94, -3.36],
      [4.52, -8.61],
      [-4.52, -8.61],
      [-5.94, -3.36],
      [-7.54, -2.27],
    ],
    [sleeperBed, chalk, steel, girderWeb, steel, girderWeb, steel, chalk],
  );
  for (let d = 0; d < railLength; d += 512) heads(yard, d, Math.min(railLength, d + 512));
  const ends = [0, railLength].map((d) => ({ model: trackModel(d) }));
  const stop = new Frame();
  stop.block([0, -4.65, 0], [14.87, 8.74, 1.72], iron, 0.62);
  for (const side of sides) stop.block([3.02 * side, 1.17, 0], [1.37, 4.33, 1.91], wine, 0.23);
  stop.block([0, 2.53, 0], [9.36, 0.88, 1.44], chalk, 0.11);
  yard.add(stop.finish(), ends, { range: 3170 });
  yard.add(f.finish(), undefined, { center: railPoint(railLength * 0.5) });
}

function foundation(yard: Yard) {
  const items = piers(yard.heightAt);
  const pier = new Frame();
  pier.hull(
    [
      [-1, 0, 0, 8.34, 5.73],
      [-0.914, 0, 0, 8.34, 5.73],
      [-0.883, 0, 0, 6.92, 4.94],
      [-0.665, 0, 0, 4.59, 3.89],
      [-0.342, 0, 0, 3.51, 3.51],
      [-0.19, 0, 0, 4.01, 3.87],
      [-0.068, 0, 0, 6.51, 4.54],
      [0, 0, 0, 7.61, 4.87],
    ],
    sand,
  );
  yard.add(
    pier.finish(),
    items.map(({ position: [x, y, z], height, yaw, abutment }) => ({
      model: transform([x, y - 7.58, z], [0, yaw, 0], [1, height - 7.58, abutment ? 1.69 : 1]),
    })),
  );
  const cap = new Frame();
  cap.hull(
    [
      [-11.43, 0, 0, 6.14, 4.66],
      [-9.14, 0, 0, 8.11, 5.18],
      [-7.94, 0, 0, 8.11, 5.18],
    ],
    basalt,
  );
  cap.block([0, -9.19, 0], [16.32, 0.81, 10.53], wine);
  yard.add(
    cap.finish(),
    items.map(({ position, yaw }) => ({ model: transform(position, [0, yaw, 0]) })),
    { range: 3620 },
  );
}

function bearing() {
  const f = new Frame();
  f.hull(
    [
      [-93.8, 0, 0, 5.14, 5.52],
      [-83.26, 0, 0, 10.68, 9.73],
      [-81.07, 0, 0, 10.68, 9.73],
    ],
    sand,
  );
  f.block([0, -81.63, 0], [21.55, 1.32, 19.65], basalt, 0.38);
  f.block([0, -80.53, 0], [20.07, 1.31, 14.18], oxblood, 0.24);
  for (const side of sides) {
    const x = 5.89 * side;
    f.hull(
      [
        [-80.31, x, 0, 3.34, 5.97],
        [-77.36, x, 0, 2.744, 4.27],
        [-74.25, x, 0, 2.745, 3.14],
      ],
      steel,
    );
    f.drum([x + side * 2.87, -77.24, 0], 2.88, 1.18, iron, 2.88, 24, across);
    f.drum([x + side * 3.48, -77.24, 0], 2.57, 0.216, zinc, 2.57, 24, across);
    f.drum([x + side * 3.67, -77.24, 0], 2.11, 0.566, steel, 2.11, 24, across);
    f.drum([x + side * 4.05, -77.24, 0], 1.32, 0.934, wine, 1.32, 12, across);
    f.drum([x + side * 4.48, -77.24, 0], 0.731, 0.871, saffron, 0.731, 6, across);
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6;
      f.drum(
        [x + side * 3.628, -77.24 + 2.34 * Math.sin(angle), 2.34 * Math.cos(angle)],
        0.132,
        0.194,
        steel,
        0.132,
        6,
        across,
      );
    }
    for (const offset of sides) {
      f.block([side * 9.545, -80.315, offset * 6.18], [1.43, 3.764, 1.26], iron);
      f.block([side * 9.545, -78.475, offset * 6.18], [1.51, 0.372, 1.38], amber);
    }
  }
  return f.finish();
}

function arch(yard: Yard) {
  const start = archCenter - archRadius,
    end = archCenter + archRadius;
  const f = new Frame();
  const girder = section(f, start, end, archDrop);
  for (const side of sides) {
    const x = 5.89 * side;
    girder(
      [
        [x - 1.96, 2.8],
        [x + 1.96, 2.8],
        [x + 1.96, 2.21],
        [x + 1.47, 2.17],
        [x + 1.47, -2.26],
        [x + 2.05, -2.31],
        [x + 2.05, -2.98],
        [x - 2.05, -2.98],
        [x - 2.05, -2.31],
        [x - 1.47, -2.26],
        [x - 1.47, 2.17],
        [x - 1.96, 2.21],
      ],
      [
        chalk,
        wine,
        oxblood,
        girderWeb,
        wine,
        oxblood,
        steel,
        oxblood,
        wine,
        girderWeb,
        oxblood,
        wine,
      ],
    );
  }
  for (let d = start + 16; d < end; d += 16) {
    const m = trackModel(d);
    const next = trackModel(d + 16);
    const y = -archDrop(d),
      ny = -archDrop(d + 16);
    const delta = d < archCenter ? 16 : -16;
    const point = (x: number, dy: number): Vec3 => transformPoint(m, [x, dy, 0]);
    f.beam(point(-5.29, y), point(5.29, y), 1.72, 3.26, iron);
    for (const side of sides) {
      const x = 5.89 * side;
      f.beam(point(x, y + 1.94), point(x, -2.53), 1.61, 1.92, iron);
      f.beam(point(x - 1.625, y + 2.61), point(x + 1.624, y + 2.61), 3.15, 1.42, oxblood);
      f.beam(point(x - 1.725, y - 2.14), point(x + 1.725, y - 2.14), 1.024, 1.11, steel);
      f.beam(
        point(x + 1.498 * side, y - 2.221),
        point(x + 1.498 * side, y + 2.19),
        0.441,
        0.687,
        wine,
      );
      if (d !== archCenter)
        f.beam(
          point(x, y + 1.86),
          transformPoint(trackModel(d + delta), [x, -3.2, 0]),
          0.95,
          1.11,
          zinc,
        );
      const inset = 4.81 * side;
      f.beam(
        point(inset, y + side * 0.392),
        transformPoint(next, [-inset, ny + side * 0.392, 0]),
        0.561,
        0.682,
        iron,
      );
    }
  }
  yard.add(f.finish(), undefined, { center: railPoint(archCenter), kind: 2202 });
  yard.add(
    bearing(),
    [start, end].map((d) => ({ model: trackModel(d) })),
    { kind: 2202, range: 4310 },
  );
}
export function viaduct(yard: Yard) {
  track(yard);
  foundation(yard);
  arch(yard);
  walkway(yard);
}
