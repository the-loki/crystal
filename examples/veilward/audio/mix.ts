import type { Sound } from "@crystal/audio";
import { event, type Step } from "@crystal/core";

export interface WardMix {
  phase: "title" | "play" | "down" | "victory";
  stage: "approach" | "court" | "bridge" | "heart" | "warden";
  health: number;
  bossPhase: 0 | 1 | 2;
  speed: number;
  time: number;
}

const gain = {
  start: 0.48,
  step: 0.163,
  jump: 0.36,
  land: 0.42,
  slash1: 0.47,
  slash2: 0.49,
  slash3: 0.52,
  roll: 0.44,
  parry: 0.59,
  guard: 0.46,
  burst: 0.59,
  heal: 0.46,
  hurt: 0.51,
  hit: 0.51,
  kill: 0.45,
  strike: 0.43,
  launch: 0.45,
  slam: 0.58,
  sweep: 0.56,
  storm: 0.48,
  lightning: 0.49,
  awaken: 0.55,
  charge: 0.39,
  checkpoint: 0.44,
  down: 0.48,
  victory: 0.56,
  thunder: 0.43,
};
export type CueKind = keyof typeof gain;
interface Cue {
  kind: CueKind;
  pan?: number;
  power?: number;
}
export const chime = event<Cue>("veilward.cue");
export type Layer = "rain" | "falls" | "pulse" | "temple" | "reed" | "battle" | "fury";
type Play = (sound: Sound) => void;
type Loop = (layer: Layer, volume: number, seconds: number, rate?: number) => void;
// Keep the combined peak below unity for three coincident transients.
const weight = [0, 1, Math.SQRT1_2, 0.55];
const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const priority: Partial<Record<CueKind, number>> = {
  down: 204,
  victory: 210,
  burst: 175,
  parry: 171,
  awaken: 183,
  lightning: 159,
  hurt: 157,
  hit: 112,
  step: 51,
  thunder: 61,
};

function cues(step: Step<unknown>, last: Map<CueKind, number>) {
  const events = step.events.read(chime);
  if (!events.length) return [];
  const now = step.tick * step.dt;
  const hits = new Map<CueKind, Required<Cue>>();
  for (const {
    value: { kind, power = 1, pan = 0 },
  } of events) {
    const gap = kind === "thunder" ? 1.2 : kind === "step" ? 0.128 : kind === "hit" ? 0.076 : 0.1;
    if (now - (last.get(kind) ?? -2) < gap || clamp(power) <= (hits.get(kind)?.power ?? 0))
      continue;
    hits.set(kind, {
      kind,
      power: clamp(power),
      pan: Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0,
    });
  }
  const active = Array.from(hits.values());
  if (active.length >= weight.length) {
    active.sort((a, b) => (priority[b.kind] ?? 100) - (priority[a.kind] ?? 100));
    active.length = weight.length - 1;
  }
  return active;
}

function sound(cue: Required<Cue>, s: WardMix, tick: number, count: number): Sound {
  const { kind: clip, power, pan } = cue;
  const step = clip === "step",
    wet = step && s.stage === "bridge";
  const random = Math.sin((tick % 137) * 87.077);
  const rate = step
    ? 0.86 + 0.22 * clamp(s.speed / 7) + random * 0.121 - (wet ? 0.1 : 0)
    : clip === "hit" || clip === "lightning" || clip.startsWith("slash")
      ? 1 + random * 0.056
      : 1;
  const strength = step ? 0.66 + 0.34 * clamp(s.speed / 5) : 1;
  return {
    clip,
    rate,
    pan,
    volume: gain[clip] * strength * Math.sqrt(power) * weight[count],
    priority: priority[clip] ?? 100,
  };
}

function layers(s: WardMix, loop: Loop, duck: number) {
  const playing = s.phase === "play";
  const danger = playing ? clamp((0.38 - s.health) / 0.3) : 0;
  const battle = playing ? s.bossPhase : 0;
  const bridge = s.stage === "bridge";
  const intense = s.stage === "court" || s.stage === "heart";
  const pace = clamp(s.speed / 7);
  const gust = 1 + 0.112 * Math.sin(s.time * 0.617) + 0.033 * Math.cos(s.time * 0.31);
  loop("rain", (0.103 + pace * 0.018) * gust * duck, 0.54);
  loop("falls", (bridge ? 0.196 : 0.069) * duck, 0.89);
  loop("pulse", danger * 0.249, 0.28, 0.82 + danger * 0.42);
  loop("temple", (s.phase === "down" ? 0.129 : 0.308) * duck, 1.15);
  loop(
    "reed",
    (s.phase === "title" || s.phase === "victory" ? 0.269 : !playing || battle ? 0 : 0.207) * duck,
    1.31,
  );
  loop(
    "battle",
    playing ? (battle === 2 ? 0.344 : battle ? 0.258 : intense ? 0.193 : 0.088) * duck : 0,
    0.38,
  );
  loop("fury", (battle === 2 ? 0.278 : battle ? 0.126 : 0) * duck, 0.61);
}

export function createMix() {
  const last = new Map<CueKind, number>();
  let accent = -3;
  return (step: Step<unknown>, s: WardMix, play: Play, loop: Loop) => {
    const now = step.tick * step.dt;
    const active = cues(step, last);
    for (const cue of active) {
      last.set(cue.kind, now);
      if ((priority[cue.kind] ?? 100) >= 157) accent = now;
      play(sound(cue, s, step.tick, active.length));
    }
    if (now === accent || (step.tick - 1) % Math.max(1, Math.round(1 / (step.dt * 8))) === 0)
      layers(s, loop, 0.66 + 0.34 * clamp((now - accent) / 1.2));
  };
}
