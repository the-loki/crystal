import { surface, transform, type Vec3 } from "@crystal/geometry";
import { axial, Frame, ivory, ramp, tau, windowpane } from "../solar/frame.ts";
import {
  bronze,
  carbon,
  ember,
  ice,
  linen,
  mount,
  saffron,
  sides,
  teal,
  vermilion,
  world,
  type Yard,
} from "./yard.ts";

export function courier(time: number, slot: number) {
  const side = slot < 2 ? -1 : 1;
  const clock = time + 42 * (slot % 2) + 21 * Math.floor(slot / 2);
  const t = clock - 84 * Math.floor(clock / 84);
  const phase = Math.max(0, t - 9);
  const span = 75;
  const elapsed =
    phase < 6
      ? (phase * phase) / 12
      : phase > span - 6
        ? span - 6 - (span - phase) ** 2 / 12
        : phase - 3;
  const a = (tau * elapsed) / (span - 6);
  const c = Math.cos(a),
    s = Math.sin(a),
    g = 1 - c;
  const x = side * (359 + 253 * s + 324 * g);
  const z = 68 - 472 * g;
  const flare = Math.exp(-27 * g);
  const y = 40 + 238 * g + 17 * (1 - flare);
  const dx = side * (253 * c + 324 * s),
    dz = -472 * s;
  const speed = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const airborne = ramp(phase, 0, 6) * (1 - ramp(phase, span - 6, span));
  const pitch = -Math.atan2((238 + 459 * flare) * s, speed);
  const lateral = (253 * 472 * (tau / (span - 6)) ** 2) / speed;
  const bank = side * Math.atan(lateral / 9.81) * airborne;
  return { x, y, z, yaw, pitch, bank, airborne };
}
function nose() {
  const d = new Frame(),
    body = new Frame();
  body.hull(
    [
      [-8, 0, -0.694, 0.944, 0.611],
      [-4, 0, 0, 2.21, 1.71],
      [2, 0, 0, 2.59, 1.91],
      [6, 0, 0.17, 1.2, 0.98],
      [9.5, 0, -0.81, 0.183, 0.136],
    ],
    teal,
    0.681,
  );
  d.add(body.finish(), [0, 0, 0], axial);
  d.hull(
    [
      [1, 0, 0.312, 2.24, 3.721],
      [1.919, 0, -0.715, 1.312, 2.044],
    ],
    windowpane,
  );
  d.hull(
    [
      [1.919, 0, -0.717, 1.349, 2.221],
      [2.34, 0, -0.994, 0.832, 1.817],
    ],
    ivory,
  );
  for (const s of sides) {
    d.block([s * 1.445, -1.843, 0], [0.42, 0.594, 6.128], carbon, 0.147);
    d.drum([s * 2.712, 0.354, -3.169], 1.179, 4.315, bronze, 0.719, 10, axial);
    d.drum([s * 2.712, 0.344, -5.453], 0.986, 0.341, carbon, 1.133, 10, axial);
    d.drum([s * 2.712, 0.351, -5.685], 0.784, 0.207, ice, 0.861, 12, axial);
    d.hull(
      [
        [0.131, 1.737 * s, -5.516, 0.37, 1.87],
        [4.144, 2.717 * s, -8.857, 0.151, 0.789],
        [4.86, 2.917 * s, -8.96, 0.106, 0.371],
      ],
      vermilion,
    );
  }
  return d.finish();
}
function chord(s: number, u: number, v: number): Vec3 {
  const x = s * (1.669 + 14.568 * v),
    r = 1 - v;
  const y =
    0.376 + 1.31 * Math.sin(Math.PI * v) + 1.795 * v ** 5 + 0.776 * Math.sin(Math.PI * u) * r;
  const z = 6.74 - 11.347 * v ** 1.843 - u * (1.79 + 8.79 * r);
  return [x, y, z];
}
function wings() {
  const sail = new Frame(),
    ribs = new Frame();
  for (const s of sides) {
    sail.add(surface(6, 14, (u, v) => chord(s, u, v), s > 0 ? linen : saffron));
    for (const u of [0, 1])
      ribs.pipe(
        Array.from({ length: 15 }, (_, i) => chord(s, u, i / 14)),
        u ? 0.16 : 0.328,
        carbon,
        6,
      );
    for (const t of [3 / 14, 8 / 14, 12 / 14, 1])
      ribs.pipe(
        Array.from({ length: 7 }, (_, j) => chord(s, j / 6, t)),
        0.137,
        bronze,
        5,
      );
    ribs.drum(chord(s, 0.21, 1), 0.37, 0.742, s > 0 ? ice : ember, 0.311, 7);
  }
  return { sail: sail.finish(), ribs: ribs.finish() };
}
export function kites(site: Yard) {
  const frames = Array.from({ length: 4 }, () => ({ ...mount(), parameter: 0 }));
  const opts = { variant: 1954, range: 4600 };
  const { ribs, sail } = wings();
  site.add(nose(), frames, { ...opts, motion: "courier" });
  site.add(
    ribs,
    frames.map(({ model }) => ({ model })),
    { ...opts, motion: "stays" },
  );
  site.add(
    sail,
    frames.map(({ model }) => ({ model })),
    { ...opts, motion: "kite", variant: 1955 },
  );
  return (time: number) => {
    for (const [slot, item] of frames.entries()) {
      const p = courier(time, slot);
      item.model.set(transform(world(p.x, p.y, p.z), [p.pitch, p.yaw, p.bank]));
      item.parameter = p.airborne * 0.63;
    }
  };
}
