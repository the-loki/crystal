import { transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { ramp, tau } from "../solar/frame.ts";
import { ergSite, mount, sides, type Yard } from "./yard.ts";

type Ground = Yard["ground"];
export const carrierRange = 6510;
export const knee = 34.87,
  shank = 62.31;

// The second harmonic bends the low northern arc away from the steep dune faces.
export function course(time: number) {
  const a = 0.565 + (time * tau) / 900;
  const c = Math.cos(a),
    s = Math.sin(a),
    d = c * c - s * s,
    h = 2 * s * c;
  const x = 666 + 1997 * s - 278 * h + 269 * d;
  const z = -45 + 1348 * c + 124 * d + 27 * h;
  const yaw = Math.atan2(1997 * c - 556 * d - 538 * h, -1348 * s - 248 * h + 54 * d);
  return { x, z, yaw };
}

function foundation(
  t: number,
  ground: Ground,
  body: Float32Array,
  route: ReturnType<typeof course>,
) {
  const { x, z, yaw } = route;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  function sample(u: number, v: number) {
    return ground(x + u * c + v * s, z - u * s + v * c);
  }
  const a = sample(-55, 57),
    b = sample(55, 57),
    d = sample(-55, -57),
    e = sample(55, -57);
  const mid = sample(0, 0);
  const h = (a + b + d + e + mid * 2) / 6 + 49 + 0.354 * Math.cos((t * tau) / 1.5);
  const pitch = Math.atan((d + e - a - b) / 272);
  const roll = Math.atan((b + e - a - d) / 259);
  body.set(transform([ergSite[0] + x, ergSite[1] + h, ergSite[2] + z], [pitch, yaw, roll]));
  return yaw;
}

function landing(t: number, side: number, bay: number) {
  const { x, z, yaw } = course(t);
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const u = side * (66 + 5 * Math.sin((bay + 1) * 0.61)),
    v = (bay - 1.5) * 49.1;
  return { x: x + c * u + s * v, z: z - s * u + c * v, yaw };
}
function step(
  foot: Float32Array,
  t: number,
  side: number,
  bay: number,
  ground: Ground,
  offset: number,
  trace: { x: number; z: number; age: number },
) {
  const cycle = Math.floor(t / 3);
  const phase = t / 3 - cycle;
  const k = ramp(phase, 0.618, 1);
  const start = cycle * 3 + 0.927 - offset;
  const a = landing(start, side, bay);
  const b = landing(start + 3, side, bay);
  trace.x = a.x;
  trace.z = a.z;
  trace.age = phase * 3;
  const x = a.x + k * (b.x - a.x),
    z = a.z + k * (b.z - a.z);
  const yaw = a.yaw + k * Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  const h = ground(x, z) + 6.4 * Math.sin(k * Math.PI);
  const c = Math.cos(yaw) * 4.87,
    s = Math.sin(yaw) * 4.87;
  const pitch = Math.atan((ground(x - s, z - c) - ground(x + s, z + c)) / 9.74);
  const roll = Math.atan((ground(x + c, z - s) - ground(x - c, z + s)) / 9.74);
  foot.set(transform([x + ergSite[0], h + ergSite[1], z + ergSite[2]], [pitch, yaw, roll]));
}

// +Y spans the link, +X follows its transverse hinge pin.
function link(m: Float32Array, from: Vec3, to: Vec3, length: number, c: number, s: number) {
  const x = to[0] - from[0],
    y = to[1] - from[1],
    z = to[2] - from[2];
  const w = Math.hypot(x, y, z);
  const h = Math.hypot(y, c * x - s * z);
  const i = (-c * y) / h,
    j = (c * x - s * z) / h,
    k = (s * y) / h;
  m[0] = (y * k - z * j) / w;
  m[1] = (z * i - x * k) / w;
  m[2] = (x * j - y * i) / w;
  m[4] = x / length;
  m[5] = y / length;
  m[6] = z / length;
  m[8] = i;
  m[9] = j;
  m[10] = k;
  m[12] = from[0];
  m[13] = from[1];
  m[14] = from[2];
}
function limb(side: number, bay: number) {
  const upper = mount(),
    lower = mount(),
    pad = mount();
  const trace = { x: 0, z: 0, age: 0 };
  const hip: Vec3 = [side * 16, -2.3, (bay - 1.5) * 32];
  const phase = 1.5 * ((bay + Number(side > 0)) % 2);
  function walk(t: number, body: Float32Array, yaw: number, ground: Ground) {
    step(pad.model, t + phase, side, bay, ground, phase, trace);
    const a = transformPoint(body, hip),
      m = pad.model;
    const b: Vec3 = [m[12], m[13], m[14]];
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2];
    const r = Math.hypot(x, z),
      d = Math.hypot(x, y, z);
    const u = Math.min(knee, (d * d + knee * knee - shank * shank) / (2 * d));
    const v = Math.sqrt(Math.max(0, knee * knee - u * u));
    const p = (u - (y * v) / r) / d;
    const q: Vec3 = [a[0] + x * p, a[1] + (y * u + r * v) / d, a[2] + z * p];
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    link(upper.model, a, q, knee, c, s);
    link(lower.model, q, b, shank, c, s);
  }
  return { walk, upper, lower, pad, trace };
}
export function strider(ground: Ground) {
  const body = mount();
  const legs = sides.flatMap((side) => Array.from({ length: 4 }, (_, i) => limb(side, i)));
  function walk(time: number, route = course(time % 900)) {
    const t = time % 900;
    const yaw = foundation(t, ground, body.model, route);
    for (const leg of legs) leg.walk(t, body.model, yaw, ground);
  }
  return { body, legs, walk };
}
