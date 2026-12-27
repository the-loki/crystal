import type { Vec3 } from "./types.ts";
import { finite } from "./validate.ts";
import { addScaled, cross, dot, normalize, scale, subtract } from "./vector.ts";

export interface CameraKey {
  time: number;
  position: Vec3;
  target: Vec3;
  fovY: number;
  roll?: number;
}

function opticalUp(position: Vec3, target: Vec3, roll: number) {
  const z = normalize(subtract(position, target));
  let x = cross([0, 1, 0], z);
  if (dot(x, x) < 1e-12) x = cross([0, 0, -1], z);
  x = normalize(x);
  const y = cross(z, x);
  return addScaled(scale(y, Math.cos(roll)), x, Math.sin(roll));
}

// Use a weighted harmonic mean. A component stops at extrema and cannot overshoot a key.
function tangents(values: number[], intervals: number[]) {
  const slopes = intervals.map((dt, i) => (values[i + 1] - values[i]) / dt);
  const output = [slopes[0]];
  for (let i = 1; i < slopes.length; i++) {
    const a = slopes[i - 1],
      b = slopes[i];
    const left = 2 * intervals[i] + intervals[i - 1];
    const right = intervals[i] + 2 * intervals[i - 1];
    output.push(a * b > 0 ? (left + right) / (left / a + right / b) : 0);
  }
  output.push(slopes[slopes.length - 1]);
  return output;
}

function channel(values: number[], intervals: number[]) {
  const slope = tangents(values, intervals);
  return (i: number, t: number) => {
    const a = values[i],
      b = values[i + 1];
    const s = t * (1 - t) * intervals[i];
    return a + (b - a) * t * t * (3 - 2 * t) + s * ((1 - t) * slope[i] - t * slope[i + 1]);
  };
}

function segment(times: number[], time: number) {
  let low = 0,
    high = times.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >>> 1;
    if (times[mid] <= time) low = mid;
    else high = mid;
  }
  return low;
}

function schedule(keys: readonly CameraKey[]) {
  if (keys.length < 2 || keys[0].time !== 0)
    throw RangeError("A camera path must start at zero and have at least two keys");
  return keys.map(({ time, position, target, fovY, roll = 0 }, i) => {
    finite(position, 3, "camera position");
    finite(target, 3, "camera target");
    finite([time, roll, fovY], 3, "camera key");
    normalize(subtract(position, target));
    if (i > 0 && time <= keys[i - 1].time) throw RangeError("Camera times must strictly increase");
    if (fovY <= 0 || fovY >= Math.PI) throw RangeError("Invalid field of view");
    return time;
  });
}

export function cameraPath(keys: readonly CameraKey[]) {
  const times = schedule(keys);
  const duration = times[times.length - 1];
  const intervals = times.slice(1).map((time, i) => time - times[i]);
  const lens = channel(
    keys.map((k) => Math.log(Math.tan(k.fovY * 0.5))),
    intervals,
  );
  const bank = channel(
    keys.map((k) => k.roll ?? 0),
    intervals,
  );
  function track(name: "position" | "target") {
    const [x, y, z] = [0, 1, 2].map((axis) =>
      channel(
        keys.map((k) => k[name][axis]),
        intervals,
      ),
    );
    return (i: number, t: number): Vec3 => [x(i, t), y(i, t), z(i, t)];
  }
  const eye = track("position"),
    look = track("target");
  function sample(time: number) {
    if (!Number.isFinite(time)) throw RangeError("Invalid camera time");
    const i = segment(times, time);
    const t = Math.min(1, Math.max(0, (time - times[i]) / intervals[i]));
    const position = eye(i, t),
      target = look(i, t);
    const up = opticalUp(position, target, bank(i, t));
    return { position, target, up, fovY: 2 * Math.atan(Math.exp(lens(i, t))) };
  }
  return { duration, sample };
}
