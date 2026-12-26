import type { Optional } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import { type FoeInput, foeSockets } from "../foes/pose.ts";
import { blend, clamp, energy, hash, ice, plus, tau, unit, up } from "./light.ts";
import type { GlowMesh } from "./mesh.ts";
import { Ribbon } from "./ribbon.ts";
import { arc } from "./storm.ts";

function channel(
  mesh: GlowMesh,
  p: Vec3,
  time: number,
  gain: number,
  r: number,
  color: Vec3,
  seed: number,
) {
  const v = clamp(gain);
  mesh.sprite(p, r * 0.75, color, 0.92 * v);
  mesh.sprite(p, r * 1.22, color, 0.89 * v, 2, r * 0.64);
  for (let i = 0; i < 11; i++) {
    const k = seed + i * 3;
    const t = (time * 1.91 + hash(k)) % 1;
    const a = (i * tau) / 11 + t * 0.57;
    const ray: Vec3 = [Math.sin(a), hash(k + 1) * 1.8 - 0.9, Math.cos(a)];
    const end = plus(p, ray, (1 - t) * r * 1.46);
    const trail = plus(end, ray, r * 0.174);
    const strength = v * Math.sin(t * Math.PI);
    mesh.stroke(end, trail, 0.027 * r, color, strength * 1.53, 0.035 * strength, 0.007 * r);
  }
}

const peaks = { strike: 0.56, sweep: 0.59, shoot: 0.6, slam: 0.62, storm: 0.65, awaken: 0.74 };
type Kind = keyof typeof peaks;
type Cast = {
  kind: Kind;
  tip: Vec3;
  base: Vec3;
  core: Vec3;
  color: Vec3;
  gain: number;
  phase: number;
  floor: number;
};
function sparks(mesh: GlowMesh, cast: Cast, time: number, slot: number) {
  const { kind, tip, base, core, color, gain, phase } = cast;
  const seed = (Math.floor(time * 19) + slot * 61) * 511;
  const axis = unit(plus(tip, base, -1));
  if (kind === "strike" || kind === "shoot") {
    const shot = kind === "shoot";
    channel(mesh, tip, time, gain, shot ? 0.34 : 0.19, color, slot * 311);
    if (shot) mesh.ring(tip, axis, 0.076 + (0.18 - 0.175 * phase), 0.022, color, gain);
    return;
  }
  if (kind === "storm" || kind === "awaken") {
    const rising = kind === "awaken";
    const center = rising ? core : plus(tip, up, 0.39);
    const r = rising ? 1.37 : 0.83;
    channel(mesh, center, time, gain, r, color, slot * 311);
    for (let i = 0; i < (rising ? 8 : 4); i++) {
      const a = (tau * i) / (rising ? 8 : 4) + time * 1.734;
      const d: Vec3 = rising
        ? [Math.sin(a), Math.cos(a), 0.18]
        : [Math.sin(a), 0.46 * Math.sin(a * 2), Math.cos(a)];
      const end = plus(center, d, r * (1.462 + 0.294 * Math.cos(a + time)));
      arc(mesh, end, center, color, 0.042, seed + i * 117, gain, 11);
      mesh.sprite(end, 0.14, color, gain * 0.7);
    }
    if (!rising) mesh.ring(center, up, r * 0.69, 0.038, ice, 0.82 * gain);
    return;
  }
  const focus = blend(base, tip, 0.731);
  const dir: Vec3 = [axis[2], 0.293, -axis[0]];
  channel(mesh, focus, time, gain, 0.72, color, slot);
  for (const s of [-1, 1]) {
    const end = plus(focus, dir, s * 1.03);
    arc(mesh, tip, end, color, 0.063, seed + s * 221, gain * 1.49, 9);
    arc(mesh, end, base, color, 0.053, seed + s * 49, gain, 13);
  }
  if (kind === "sweep" && phase > 0.42 && phase < 0.78) {
    const ground: Vec3 = [tip[0], cast.floor + 0.022, tip[2]];
    arc(mesh, tip, ground, color, 0.054, seed + 313, gain * 1.82, 11);
  }
}

export function enemyCaster(slot: number) {
  const trail = new Ribbon();
  let cast: Optional<Cast>;
  function reset() {
    trail.reset();
    cast = undefined;
  }
  function step(time: number, input: FoeInput) {
    cast = undefined;
    if (input.visible === false || input.dead || input.action === "down") {
      reset();
      return;
    }
    const { action, phase = 0, weight = 1 } = input;
    if (!action || !(action in peaks)) return;
    const kind = action as Kind;
    const peak = peaks[kind];
    const { tip, core, right, origin } = foeSockets(slot, input);
    const color = energy(input.stage);
    const gain = clamp((phase / peak) * 1.24) * clamp((peak + 0.19 - phase) * 5.6) * weight;
    const point = kind === "storm" || kind === "shoot" ? origin : tip;
    const base = kind === "shoot" ? core : right;
    cast = { kind, base, tip: point, core, color, gain, phase, floor: input.position[1] };
    if (kind === "sweep" || kind === "slam" || kind === "strike") {
      const strength = gain * clamp((phase - peak + 0.224) * 13);
      trail.sample(time, kind, right, tip, color, strength);
    }
  }
  function draw(mesh: GlowMesh, time: number) {
    if (cast && cast.gain > 0) sparks(mesh, cast, time, slot);
    trail.render(mesh, time, slot === 5 ? 2.47 : 1);
  }
  return { step, draw, reset };
}
