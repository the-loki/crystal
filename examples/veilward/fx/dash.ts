import { transformPoint, type Vec3 } from "@crystal/geometry";
import { type HeroInput, pose } from "../hero/pose.ts";
import { blend, clamp, hash, ice, jade, plus, sun, up } from "./light.ts";
import type { GlowMesh } from "./mesh.ts";

function snapshot(input: HeroInput, time: number) {
  const { bones, sockets } = pose(input);
  const point = (m: Float32Array): Vec3 => [m[12], m[13], m[14]];
  const limbs = (["left", "right"] as const).map((side) => ({
    upper: point(bones[`${side}Upper`]),
    fore: point(bones[`${side}Fore`]),
    hand: point(bones[`${side}Fist`]),
    knee: point(bones[`${side}Shin`]),
    foot: point(bones[`${side}Foot`]),
  }));
  const head = transformPoint(bones.head, [0, 0.149, 0]),
    hip = point(bones.hip);
  const tracks = [sockets.tip, sockets.core, limbs[0].foot, limbs[1].foot, head];
  const strength = clamp((input.weight ?? 1) * Math.sin((input.phase ?? 0.5) * Math.PI));
  return { time, hip, head, sockets, limbs, tracks, strength };
}
type Echo = ReturnType<typeof snapshot>;

function silhouette(mesh: GlowMesh, echo: Echo, gain: number) {
  const { sockets, hip, head, limbs } = echo;
  const { chest, grip, tip } = sockets;
  function body(a: Vec3, b: Vec3, r: number, end = r) {
    mesh.stroke(a, b, r, jade, gain, gain, end, 8);
  }
  body(plus(head, up, 0.146), plus(head, up, -0.097), 0.114, 0.135);
  body(head, chest, 0.094, 0.129);
  body(chest, hip, 0.234, 0.175);
  body(limbs[0].upper, limbs[1].upper, 0.089);
  for (const limb of limbs) {
    body(limb.upper, limb.fore, 0.126, 0.063);
    body(limb.fore, limb.hand, 0.087, 0.047);
    body(hip, limb.knee, 0.122, 0.079);
    body(limb.knee, limb.foot, 0.091, 0.062);
  }
  mesh.stroke(grip, tip, 0.039, ice, gain * 1.2);
  mesh.sprite(head, 0.142, jade, gain * 0.74);
}
export class Dash {
  private echoes: Echo[] = [];
  sample(input: HeroInput, time: number) {
    if (input.action !== "dodge") return;
    const echo = snapshot(input, time);
    const old = this.echoes.at(-1);
    if (old && (time - old.time > 0.045 || Math.hypot(...plus(old.hip, echo.hip, -1)) > 1.37))
      this.reset();
    if (this.echoes.at(-1)?.time === time) this.echoes.pop();
    if (this.echoes.length === 14) this.echoes.shift();
    this.echoes.push(echo);
  }
  draw(mesh: GlowMesh, time: number) {
    const latest = this.echoes.at(-1);
    if (!latest || time - latest.time > 0.221) return;
    for (let i = 0; i < this.echoes.length; i++) {
      const echo = this.echoes[i];
      const age = Math.max(0, time - echo.time);
      const gain = clamp(1 - age / 0.221) * echo.strength;
      if (gain <= 0) continue;
      const tick = Math.round(echo.time * 60);
      if (tick % 3 === 0 && age > 0.012)
        silhouette(mesh, echo, gain * clamp((age - 0.012) / 0.039));
      const next = this.echoes[i + 1];
      if (!next) continue;
      for (let j = 0; j < echo.tracks.length; j++) {
        const a = echo.tracks[j],
          b = next.tracks[j];
        const r = j === 1 ? 0.16 : 0.032;
        mesh.stroke(a, b, r, j === 4 ? sun : jade, 0.88 * gain, 0.88 * gain);
        const point = plus(blend(a, b, 0.4), up, hash(tick * 13 + j) * age * 1.7);
        mesh.sprite(point, r * 0.44, ice, gain);
      }
    }
  }
  reset() {
    this.echoes.length = 0;
  }
}
