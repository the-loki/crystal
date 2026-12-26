import type { Quat } from "@crystal/geometry";
import { accessor } from "./accessor.ts";
import {
  check,
  type Document,
  entry,
  index,
  list,
  object,
  optional,
  type Storage,
} from "./document.ts";
import { type Pose, quaternion, type Tree, update } from "./nodes.ts";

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
  check(interpolation === "LINEAR" || interpolation === "STEP", "unsupported interpolation");
  const input = accessor(doc, sampler.input, "times");
  const output = accessor(doc, sampler.output, path);
  check(output.count === input.count, "animation counts differ");
  storage.allocate("animation", input.count * (output.width + 1) * 4);
  const times = new Float32Array(input.count);
  const values = new Float32Array(input.count * output.width);
  for (let i = 0; i < times.length; i++) {
    times[i] = input.get(i);
    check(times[i] >= 0 && (!i || times[i] > times[i - 1]), "invalid animation times");
    const base = i * output.width;
    for (let j = 0; j < output.width; j++) values[base + j] = output.get(i, j);
    if (path === "rotation") quaternion(Array.from(values.subarray(base, base + 4)));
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

function slerp(q: Float32Array, a: number, b: number, t: number): Quat {
  let dot = 0;
  for (let i = 0; i < 4; i++) dot += q[a + i] * q[b + i];
  const sign = dot < 0 ? -1 : 1;
  const angle = Math.acos(Math.min(1, Math.abs(dot)));
  const weight = (x: number) => (angle < 0.001 ? x : Math.sin(x * angle) / Math.sin(angle));
  const l = weight(1 - t),
    r = sign * weight(t);
  const mix = (i: number) => q[a + i] * l + q[b + i] * r;
  return [mix(0), mix(1), mix(2), mix(3)];
}

function apply(track: Track, pose: Pose, seconds: number) {
  const { times, values, path, interpolation } = track;
  const first = interval(times, seconds),
    last = Math.min(times.length - 1, first + 1);
  const t =
    first === last || interpolation === "STEP"
      ? 0
      : Math.max(0, (seconds - times[first]) / (times[last] - times[first]));
  if (path === "rotation") pose.rotation = slerp(values, first * 4, last * 4, t);
  else {
    const mix = (i: number) => values[3 * first + i] * (1 - t) + values[3 * last + i] * t;
    pose[path] = [mix(0), mix(1), mix(2)];
  }
}

function sample(graph: Tree, tracks: Track[], seconds: number) {
  check(Number.isFinite(seconds), "expected finite sample time");
  const overrides = new Map<number, Pose>();
  for (const track of tracks) {
    const { node } = track;
    const pose = overrides.get(node) ?? { ...graph.nodes[node] };
    apply(track, pose, seconds);
    overrides.set(node, pose);
  }
  update(graph, overrides);
}

function clipsOf(doc: Document, graph: Tree, live: Storage) {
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

export function playback(doc: Document, graph: Tree, live: Storage) {
  const clips = clipsOf(doc, graph, live);
  const animations = clips.map(({ name, duration }) => ({ name, duration }));
  let closed = false;
  update(graph);
  return {
    matrices: graph.matrices,
    animations,
    sample(clip: number, seconds: number) {
      check(!closed, "model destroyed");
      sample(graph, clips[index(clip, clips, "clip")].tracks, seconds);
    },
    reset() {
      check(!closed, "model destroyed");
      update(graph);
    },
    destroy() {
      closed = true;
      graph.nodes.length = graph.order.length = graph.matrices.length = clips.length = 0;
      graph.instances.clear();
      live.release();
    },
  };
}
