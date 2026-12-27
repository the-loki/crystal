import type { Optional } from "@crystal/core";

export interface AnimationTarget {
  readonly skins?: readonly { name: string; joints: ArrayLike<number>; revision: number }[];
  readonly nodeNames?: readonly string[];
  readonly matrices?: readonly Float32Array[];
  readonly animations: readonly { name: string; duration: number }[];
  sample(clip: number, time: number): void;
  blend?(from: number, fromTime: number, to: number, toTime: number, weight: number): void;
}
export interface Slice {
  clip: number | string;
  start?: number;
  end?: number;
  speed?: number;
  loop?: boolean;
}
export interface Marker {
  clip: number | string;
  time: number;
  name: string;
}
export type Notice =
  | { type: "marker"; name: string; time: number }
  | { type: "complete" | "loop"; time: number }
  | { type: "skipped"; count: number; time: number };
export type Emit = (notice: Notice) => void;

function clipId(target: AnimationTarget, clip: Slice["clip"]) {
  const clips = target.animations;
  if (typeof clip === "string") {
    const id = clips.findIndex((c) => c.name === clip);
    if (id < 0 || clips.some((c, i) => i !== id && c.name === clip))
      throw RangeError("Unknown or ambiguous clip");
    return id;
  }
  if (!Number.isInteger(clip) || !clips[clip]) throw RangeError("Invalid clip index");
  return clip;
}
export function markers(target: AnimationTarget, items: readonly Marker[]) {
  if (items.length > 128) throw RangeError("Too many animation markers");
  return items.map(({ clip, time, name }) => {
    const index = clipId(target, clip);
    if (
      !name ||
      name.length > 128 ||
      !Number.isFinite(time) ||
      time < 0 ||
      time > target.animations[index].duration
    )
      throw RangeError("Invalid animation marker");
    return { clip: index, name, time };
  });
}

export type Markers = ReturnType<typeof markers>;
export function rate(speed: number) {
  if (!Number.isFinite(speed) || Math.abs(speed) > 16) throw RangeError("Invalid animation speed");
  return speed;
}

export function track(target: AnimationTarget, items: Markers, options: Slice) {
  const clip = clipId(target, options.clip);
  const { duration } = target.animations[clip];
  const { start = 0, end = duration, speed = 1, loop = true } = options;
  rate(speed);
  if (
    !Number.isFinite(duration) ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start > end ||
    end > duration ||
    (end - start < 1e-9 && duration !== 0)
  )
    throw RangeError("Invalid animation slice");
  const list = items.filter((m) => m.clip === clip && m.time >= start && m.time <= end);
  const forward = list.slice().sort((a, b) => a.time - b.time),
    reverse = list.sort((a, b) => b.time - a.time);
  return {
    clip,
    start,
    end,
    speed,
    loop,
    forward,
    reverse,
    time: speed < 0 ? end : start,
    ended: duration === 0,
  };
}
export type Track = ReturnType<typeof track>;

function crossed(t: Track, to: number, emit: Optional<Emit>) {
  if (!emit) return;
  const reverse = t.speed < 0,
    sign = reverse ? -1 : 1;
  const eps = Math.min(1e-10, (t.end - t.start) * 1e-9);
  for (const { time, name } of reverse ? t.reverse : t.forward)
    if ((time - t.time) * sign > eps && (time - to) * sign <= eps)
      emit({ type: "marker", time, name });
}

function wrap(t: Track, emit: Optional<Emit>) {
  emit?.({ type: "loop", time: t.time });
  t.time = t.speed < 0 ? t.end : t.start;
  if (emit)
    for (const { time, name } of t.forward)
      if (time === t.time) emit({ type: "marker", time, name });
}

export function move(t: Track, dt: number, emit?: Emit) {
  if (t.ended || !t.speed) return false;
  const sign = Math.sign(t.speed),
    edge = sign < 0 ? t.start : t.end;
  let remaining = Math.abs(t.speed * dt);
  const span = t.end - t.start,
    epsilon = Math.min(1e-10, span * 1e-9);
  let laps = 0;
  while (remaining > 0) {
    const distance = Math.abs(edge - t.time),
      arrived = remaining + epsilon >= distance;
    const to = arrived ? edge : t.time + remaining * sign;
    crossed(t, to, emit);
    t.time = to;
    if (!arrived) break;
    if (!t.loop) {
      t.ended = true;
      emit?.({ type: "complete", time: t.time });
      break;
    }
    wrap(t, emit);
    remaining -= distance;
    if (++laps === 8 && remaining >= span) {
      const count = Math.floor((remaining + epsilon) / span);
      remaining -= count * span;
      emit?.({ type: "skipped", count, time: t.time });
    }
  }
  return true;
}
