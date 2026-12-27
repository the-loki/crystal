import type { Optional } from "@crystal/core";
import {
  type AnimationTarget,
  type Emit,
  type Marker,
  type Markers,
  markers,
  move,
  rate,
  type Slice,
  type Track,
  track,
} from "./track.ts";

export interface PlayerOptions extends Partial<Slice> {
  paused?: boolean;
  markers?: readonly Marker[];
}
export type AnimationChange =
  | ({ action: "play"; fade?: number } & Slice)
  | { action: "pause" | "resume" }
  | { action: "seek"; time: number }
  | { action: "speed"; speed: number };

interface Next {
  track: Track;
  fade: number;
}
export interface Player {
  readonly target: AnimationTarget;
  readonly markers: Markers;
  track: Track;
  paused: boolean;
  hold: boolean;
  dirty: boolean;
  pending: Optional<Next>;
  transition: Optional<{ from: Track; duration: number; elapsed: number }>;
}

export function player(target: AnimationTarget, options: PlayerOptions = {}): Player {
  const events = markers(target, options.markers ?? []);
  const first = track(target, events, { ...options, clip: options.clip ?? 0 });
  target.sample(first.clip, first.time);
  return {
    target,
    markers: events,
    track: first,
    paused: options.paused ?? false,
    hold: false,
    dirty: false,
    pending: undefined,
    transition: undefined,
  };
}

function start(p: Player, next: Next) {
  p.transition = next.fade ? { from: p.track, duration: next.fade, elapsed: 0 } : undefined;
  p.track = next.track;
  p.pending = undefined;
  p.hold = false;
  p.dirty = true;
  p.paused = false;
}

export function prepare(p: Player, change: AnimationChange) {
  switch (change.action) {
    case "play": {
      const { fade = 0 } = change;
      if (!Number.isFinite(fade) || fade < 0 || (fade > 0 && !p.target.blend))
        throw RangeError("Invalid animation fade");
      const next = { track: track(p.target, p.markers, change), fade };
      return () => {
        if (fade && p.transition && !p.paused) p.pending = next;
        else start(p, next);
      };
    }
    case "seek": {
      if (!Number.isFinite(change.time)) throw RangeError("Invalid animation time");
      return () => {
        p.track.time = Math.min(p.track.end, Math.max(p.track.start, change.time));
        p.track.ended = p.track.start === p.track.end;
        p.hold = true;
        p.transition = p.pending = undefined;
      };
    }
    case "speed": {
      const speed = rate(change.speed);
      return () => {
        const t = p.track;
        if ((speed < 0 && t.time > t.start) || (speed > 0 && t.time < t.end)) t.ended = false;
        t.speed = speed;
      };
    }
    case "pause":
    case "resume":
      return () => {
        p.paused = change.action === "pause";
      };
    default:
      throw RangeError("Unknown animation command");
  }
}

export function control(p: Player, change: AnimationChange) {
  prepare(p, change)();
}

export function advance(p: Player, dt: number, emit: Emit) {
  if (!p.transition && p.pending && !p.paused) start(p, p.pending);
  const { track: t, target, transition: fade } = p;
  if (p.hold || (p.paused && p.dirty && !fade)) {
    p.hold = p.dirty = false;
    target.sample(t.clip, t.time);
    return;
  }
  if (p.paused) return;
  const changed = move(t, dt, emit) || p.dirty;
  p.dirty = false;
  if (fade) {
    move(fade.from, dt);
    fade.elapsed += dt;
    if (fade.elapsed + 1e-10 < fade.duration) {
      const { from } = fade;
      const k = fade.elapsed / fade.duration;
      target.blend?.(from.clip, from.time, t.clip, t.time, k * k * (3 - 2 * k));
      return;
    }
    p.transition = undefined;
  }
  if (changed || fade) target.sample(t.clip, t.time);
}
