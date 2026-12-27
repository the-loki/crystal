import type { Quat, Vec3 } from "@crystal/math";
import { check } from "../check.ts";
import { accessor } from "./accessor.ts";
import { type Document, entry, index, list, object, optional, type Storage } from "./document.ts";
import type { Pose, Tree } from "./nodes.ts";

function channel(doc: Document, tree: Tree, samplers: unknown, value: unknown, storage: Storage) {
  const item = object(value, "channel");
  const target = object(item.target, "animation target");
  const node = index(target.node, tree.nodes, "animation node");
  const path = target.path;
  check(
    path === "rotation" || path === "translation" || path === "scale",
    "unsupported animation path",
  );
  check(!tree.nodes[node].matrix, "matrix nodes cannot be animated");
  const sampler = entry(samplers, item.sampler, "sampler");
  const interpolation = optional(sampler.interpolation, "LINEAR");
  check(
    interpolation === "LINEAR" || interpolation === "STEP" || interpolation === "CUBICSPLINE",
    "unsupported interpolation",
  );
  const input = accessor(doc, sampler.input, "times");
  const output = accessor(doc, sampler.output, path);
  const cubic = interpolation === "CUBICSPLINE";
  check(!cubic || input.count >= 2, "cubic interpolation requires two keys");
  check(output.count === input.count * (cubic ? 3 : 1), "animation counts differ");
  storage.allocate("animation", (output.count * output.width + input.count) * 4);
  const times = new Float32Array(input.count);
  const values = new Float32Array(output.count * output.width);
  for (let i = 0; i < times.length; i++) {
    times[i] = input.get(i);
    check(times[i] >= 0 && (!i || times[i] > times[i - 1]), "invalid animation times");
  }
  for (let i = 0; i < output.count; i++) {
    const base = i * output.width;
    for (let j = 0; j < output.width; j++) values[base + j] = output.get(i, j);
    if (path === "rotation" && (!cubic || i % 3 === 1)) {
      const n = Math.hypot(values[base], values[base + 1], values[base + 2], values[base + 3]);
      check(Math.abs(n - 1) < Math.max(0.001, 2 * output.quantization), "invalid rotation");
      for (let j = 0; j < 4; j++) values[base + j] /= n;
    }
  }
  return { node, path, times, values, interpolation } as const;
}

type Track = ReturnType<typeof channel>;
function interval(times: Float32Array, t: number) {
  let lo = 0,
    hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (times[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function normalize(x: number, y: number, z: number, w: number): Quat {
  const length = Math.hypot(x, y, z, w);
  check(length > 0 && Number.isFinite(length), "invalid interpolated rotation");
  return [x / length, y / length, z / length, w / length];
}

function slerp(a: Quat, b: Quat, t: number): Quat {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot < 0 ? -1 : 1;
  const angle = Math.acos(Math.min(1, Math.abs(dot)));
  const weight = (x: number) => (angle < 0.001 ? x : Math.sin(x * angle) / Math.sin(angle));
  const l = weight(1 - t),
    r = sign * weight(t);
  return normalize(
    a[0] * l + b[0] * r,
    a[1] * l + b[1] * r,
    a[2] * l + b[2] * r,
    a[3] * l + b[3] * r,
  );
}

function mix(a: Vec3, b: Vec3, t: number): Vec3 {
  const s = 1 - t;
  return [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
}

function blend(a: Pose, b: Pose, t: number): Pose {
  return {
    translation: mix(a.translation, b.translation, t),
    rotation: slerp(a.rotation, b.rotation, t),
    scale: mix(a.scale, b.scale, t),
  };
}

function cubic(track: Track, pose: Pose, key: number, dt: number, t: number) {
  const { values, path } = track;
  const n = path === "rotation" ? 4 : 3,
    offset = (key * 3 + 1) * n;
  const a = t * t * (3 - 2 * t),
    outgoing = t * (1 - t) * (1 - t) * dt,
    incoming = (t - 1) * t * t * dt;
  function at(i: number) {
    const k = offset + i;
    if (!dt) return values[k];
    return (
      values[k] * (1 - a) +
      values[k + n] * outgoing +
      values[k + 2 * n] * incoming +
      values[k + 3 * n] * a
    );
  }
  if (path === "rotation") pose.rotation = normalize(at(0), at(1), at(2), at(3));
  else pose[path] = [at(0), at(1), at(2)];
}

function apply(track: Track, pose: Pose, seconds: number) {
  const { times, values, path, interpolation } = track;
  const first = interval(times, seconds),
    last = Math.min(times.length - 1, first + 1);
  const dt = times[last] - times[first];
  const t = dt === 0 || interpolation === "STEP" ? 0 : Math.max(0, (seconds - times[first]) / dt);
  if (interpolation === "CUBICSPLINE") return cubic(track, pose, first, dt, t);
  if (path === "rotation") {
    const q = (i: number): Quat => [values[i], values[i + 1], values[i + 2], values[i + 3]];
    pose.rotation = slerp(q(first * 4), q(last * 4), t);
  } else {
    const value = (i: number) => values[3 * first + i] * (1 - t) + values[3 * last + i] * t;
    pose[path] = [value(0), value(1), value(2)];
  }
}

export function sample(graph: Tree, tracks: Track[], seconds: number) {
  check(Number.isFinite(seconds), "expected finite sample time");
  const overrides = new Map<number, Pose>();
  for (const track of tracks) {
    const { node } = track;
    const { translation, rotation, scale } = graph.nodes[node];
    const pose = overrides.get(node) ?? { translation, rotation, scale };
    apply(track, pose, seconds);
    overrides.set(node, pose);
  }
  return overrides;
}

export function crossfade(graph: Tree, a: Map<number, Pose>, b: Map<number, Pose>, weight: number) {
  check(weight >= 0 && weight <= 1, "blend weight out of range");
  for (const [id, pose] of a) a.set(id, blend(pose, b.get(id) ?? graph.nodes[id], weight));
  for (const [id, pose] of b) if (!a.has(id)) a.set(id, blend(graph.nodes[id], pose, weight));
  return a;
}

export function clipsOf(doc: Document, graph: Tree, live: Storage) {
  let total = 0;
  return list(doc.root.animations, "animations").map((value) => {
    const animation = object(value, "animation");
    const channels = list(animation.channels, "channels");
    total += channels.length;
    check(channels.length && total <= 4096, "invalid channel count");
    const targets = new Set<string>();
    const tracks = channels.map((c) => channel(doc, graph, animation.samplers, c, live));
    let duration = 0;
    for (const { node, path, times } of tracks) {
      const key = `${node}/${path}`;
      check(!targets.has(key), "duplicate target");
      targets.add(key);
      duration = Math.max(duration, times[times.length - 1]);
    }
    const name = typeof animation.name === "string" ? animation.name : "";
    return { name, duration, tracks };
  });
}
