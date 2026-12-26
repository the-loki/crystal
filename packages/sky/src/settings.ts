import type { Vec3 } from "@crystal/renderer";
import { type EclipseTransit, obscuration, transit } from "./eclipse.ts";

export interface CloudOptions {
  distance?: number;
  convection?: number;
  cirrus?: number;
  base?: number;
  thickness?: number;
  scale?: number;
  coverage?: number;
  density?: number;
  offset?: readonly [number, number];
  wind?: readonly [number, number];
  steps?: number;
}

export interface SkyOptions {
  horizon?: "local" | "planet";
  eclipse?: boolean | EclipseTransit;
  sunDirection?: Vec3;
  sunIntensity?: number;
  sunTint?: Vec3;
  sunRadius?: number;
  moonDirection?: Vec3;
  moonIntensity?: number;
  moonRadius?: number;
  stars?: number;
  rayleigh?: number;
  mie?: number;
  ozone?: number;
  anisotropy?: number;
  ground?: Vec3;
  clouds?: boolean | CloudOptions;
  position?: Vec3;
  metersPerUnit?: number;
  time?: number;
}

export const daylight = {
  sunDirection: [0.42, 0.46, -0.83],
  mie: 0.43,
  ozone: 1.65,
  rayleigh: 0.88,
  clouds: { coverage: 0.48, steps: 40, density: 10, scale: 0.78 },
} as const satisfies SkyOptions;
export const sunset = {
  sunDirection: [0.16, 0.025, -0.99],
  sunIntensity: 13,
  sunRadius: 0.015,
  mie: 1.25,
  ozone: 1.25,
  clouds: { coverage: 0.42, steps: 40, density: 9, scale: 0.84, thickness: 1150 },
} as const satisfies SkyOptions;
export const night = {
  sunDirection: [-0.4, -0.45, 0.87],
  moonDirection: [0.18, 0.54, -1],
  moonIntensity: 0.7,
  moonRadius: 0.025,
  stars: 1.5,
  clouds: { coverage: 0.34, steps: 36, density: 8, scale: 0.9 },
} as const satisfies SkyOptions;

export const parameterBytes = 56 * 4;
const planet = 6360;
const lunar = [0.45, 0.67, 1];
const ray = [0.005802, 0.013558, 0.0331];
const absorption = [0.00065, 0.001881, 0.000085];

export function bounded(n: number, min: number, max: number) {
  if (!Number.isFinite(n) || n < min || n > max) throw RangeError("Invalid atmospheric parameter");
  return n;
}

function source(data: Float32Array, offset: number, direction: Vec3, intensity: number) {
  if (direction.length !== 3) throw RangeError("Expected a 3D light direction");
  const length = bounded(Math.hypot(...direction), 1e-8, 1e10);
  for (let i = 0; i < 3; i++) data[offset + i] = direction[i] / length;
  data[offset + 3] = bounded(intensity, 0, 256);
}

function tint(data: Float32Array, offset: number, color: Vec3, max: number) {
  if (color.length !== 3) throw RangeError("Expected RGB");
  for (let i = 0; i < 3; i++) data[offset + i] = bounded(color[i], 0, max);
}

function air(data: Float32Array, options: SkyOptions, altitude: number) {
  source(data, 0, options.sunDirection ?? daylight.sunDirection, options.sunIntensity ?? 9.4);
  const { horizon = "local", eclipse } = options;
  if (horizon !== "local" && horizon !== "planet") throw RangeError("Invalid sky horizon");
  data[48] = Number(horizon === "planet");
  data[23] = bounded(options.sunRadius ?? 0.004675, 0.0001, 0.1);
  data[27] = bounded(options.moonRadius ?? 0.009, 0.0001, 0.1);
  const moon =
    typeof eclipse === "object"
      ? transit(
          data,
          bounded(eclipse.progress, 0, 1),
          bounded(eclipse.inclination ?? 0, -Math.PI, Math.PI),
        )
      : (options.moonDirection ?? night.moonDirection);
  source(data, 4, moon, options.moonIntensity ?? 0);
  if (eclipse) data[7] = 0;
  data[55] = eclipse ? obscuration(data) : 0;
  data[8] = bounded(options.rayleigh ?? 1, 0, 8);
  data[9] = bounded(options.mie ?? 1, 0, 12);
  data[10] = bounded(options.ozone ?? 1, 0, 5);
  data[11] = bounded(options.anisotropy ?? 0.79, -0.95, 0.95);
  tint(data, 12, options.sunTint ?? [1, 0.98, 0.96], 8);
  data[15] = data[48] ? Math.round(altitude * 1000) * 0.001 : Math.round(altitude * 100) * 0.01;
  tint(data, 16, options.ground ?? [0.14, 0.12, 0.096], 1);
  data[19] = Math.min(1, Math.max(0, (-data[1] - 0.05) * 6));
  data[31] = bounded(options.stars ?? 0, 0, 20);
}

// Integrate the direct beam in kilometres, matching the spherical-shell shader.
function illuminate(data: Float32Array, offset: number, body: number, h: number) {
  const r = planet + h;
  const b = r * data[body + 1];
  const horizon = h * (2 * planet + h);
  const irradiance = b < -Math.sqrt(horizon) ? 0 : data[body + 3];
  let rayDepth = 0,
    mieDepth = 0,
    ozoneDepth = 0;
  if (irradiance > 0) {
    const length = Math.sqrt(b * b + (100 - h) * (2 * planet + 100 + h)) - b;
    for (let i = 0; i < 24; i++) {
      const t = length * ((i + 0.5) / 24) ** 2;
      const step = (length * (2 * i + 1)) / 576;
      const y = Math.max(0, Math.sqrt(r * r + t * (t + 2 * b)) - planet);
      rayDepth += step * Math.exp(-y / 8);
      mieDepth += step * Math.exp(-y / 1.2);
      ozoneDepth += step * Math.max(0, 1 - Math.abs(y - 25) / 15);
    }
  }
  for (let i = 0; i < 3; i++) {
    const tau =
      data[8] * ray[i] * rayDepth +
      data[9] * 0.00444 * mieDepth +
      data[10] * absorption[i] * ozoneDepth;
    data[offset + i] = (body === 0 ? data[12 + i] : lunar[i]) * irradiance * Math.exp(-tau);
  }
}

function lighting(data: Float32Array) {
  illuminate(data, 20, 0, data[15]);
  illuminate(data, 24, 4, data[15]);
  for (let i = 0; i < 3; i++) {
    data[52 + i] = data[20 + i];
    data[20 + i] *= 1 - data[55];
  }
  const body = data[24] + data[25] + data[26] > data[20] + data[21] + data[22] ? 4 : 0;
  for (let i = 0; i < 3; i++) data[44 + i] = data[body + i];
  data[47] = Number(body === 4);
  const day = Math.min(1, Math.max(0, (data[1] + 0.08) * 2));
  const twilight = Math.min(1, Math.max(0, (data[1] + 0.14) * 8)) * (1 - day);
  for (let i = 0; i < 3; i++) {
    data[28 + i] =
      (0.21 + 0.11 * i) * day * (data[3] / 9.4) * data[12 + i] +
      (0.19 - 0.045 * i) * twilight * (data[3] / 9.4) +
      (0.012 + 0.018 * i) * data[7] +
      data[19] * (0.001 + i * 0.002);
    data[28 + i] *= 1 - data[55] * (0.818 - i * 0.026);
  }
}

function clouds(data: Float32Array, options: SkyOptions, altitude: number, unit: number) {
  const c = typeof options.clouds === "object" ? options.clouds : {};
  const time = bounded(options.time ?? 0, -1e12, 1e12);
  const p = options.position ?? [0, 0, 0];
  const offset = c.offset ?? [0, 0];
  if (offset.length !== 2) throw RangeError("Expected a horizontal cloud offset");
  const wind = c.wind ?? [13, 4];
  if (wind.length !== 2) throw RangeError("Expected horizontal wind");
  data[32] = bounded(c.base ?? 1200, 10, 32000) * 0.001;
  data[33] = bounded(c.thickness ?? 1050, 10, 15000) * 0.001;
  data[34] = options.clouds ? bounded(c.coverage ?? 0.54, 0, 1) : 0;
  data[35] = bounded(c.density ?? 6, 0, 100);
  data[36] =
    p[0] * unit -
    bounded(offset[0], -1e6, 1e6) * 0.001 -
    bounded(wind[0], -1000, 1000) * 0.001 * time;
  data[37] = altitude;
  data[38] =
    p[2] * unit -
    bounded(offset[1], -1e6, 1e6) * 0.001 -
    bounded(wind[1], -1000, 1000) * 0.001 * time;
  data[39] = bounded(c.scale ?? 1, 0.05, 20);
  data[43] = bounded(c.steps ?? 28, 4, 96);
  if (!Number.isInteger(c.steps ?? 28)) throw RangeError("Expected integer cloud steps");
  data[49] = bounded(c.distance ?? 23000, 1000, 250000) * 0.001;
  data[50] = bounded(c.convection ?? 0, 0, 1);
  data[51] = bounded(c.cirrus ?? 0, 0, 1);
  if ((data[34] === 0 && data[51] === 0) || data[35] === 0) {
    data.fill(0, 32, 44);
    data.fill(0, 49, 52);
  }
}

function sameAir(data: Float32Array, previous?: Float32Array) {
  if (!previous || previous[48] !== data[48] || previous[55] !== data[55]) return false;
  const end = data[48] ? 19 : 16;
  for (let i = 0; i < end; i++) if (data[i] !== previous[i]) return false;
  return true;
}

export function pack(data: Float32Array, options: SkyOptions, previous?: Float32Array) {
  const position = options.position ?? [0, 0, 0];
  if (position.length !== 3) throw RangeError("Expected a sky observation point");
  for (const coord of position) bounded(coord, -1e9, 1e9);
  const unit = bounded(options.metersPerUnit ?? 1, 1e-5, 1e5) * 0.001;
  const altitude = bounded(Math.max(0, position[1] * unit), 0, 80);
  if (previous) data.set(previous);
  air(data, options, altitude);
  const changed = !sameAir(data, previous);
  if (changed) lighting(data);
  clouds(data, options, altitude, unit);
  if (
    (data[34] || data[51]) &&
    (changed || previous?.[32] !== data[32] || previous?.[33] !== data[33])
  ) {
    illuminate(data, 40, data[47] * 4, data[32] + 0.6 * data[33]);
    for (let i = 0; i < 3; i++) data[40 + i] *= 1 - data[55];
  }
  return changed;
}

export function environment(data: Float32Array) {
  const rgb = (v: Vec3) => Object.freeze(v);
  const read = (i: number) => rgb([data[i], data[i + 1], data[i + 2]]);
  const ambient = read(28);
  const sunDirection = read(44);
  const sunColor = read(data[47] ? 24 : 20);
  const skyTop = rgb([ambient[0] * 0.4, ambient[1] * 0.85, ambient[2] * 1.55]);
  const skyHorizon = rgb([ambient[0] * 2.9, ambient[1] * 2.2, ambient[2] * 2]);
  return Object.freeze({
    sunDirection,
    sunColor,
    skyTop,
    skyHorizon,
    ambient,
    fogColor: skyHorizon,
    fogDensity: 0,
  });
}
