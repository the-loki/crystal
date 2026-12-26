import type { Vec3 } from "@crystal/geometry";
import { blend, clamp, hash, ice, jade, plus, sun } from "./light.ts";
import type { GlowMesh } from "./mesh.ts";

interface Blade {
  time: number;
  base: Vec3;
  tip: Vec3;
  color: Vec3;
  gain: number;
}
function half(a: Blade, b: Blade, c: Blade, d: Blade, key: "tip" | "base"): Vec3 {
  // Catmull-Rom at t = 1/2. The actual samples stay on the strip.
  const point = blend(b[key], c[key], 0.5);
  return blend(point, blend(a[key], d[key], 0.5), -0.125);
}
function panel(mesh: GlowMesh, a: Blade, b: Blade, now: number, scale: number) {
  const u = clamp(1 - (now - a.time) / 0.181),
    v = clamp(1 - (now - b.time) / 0.181);
  if (!v) return;
  const ga = a.gain * u * (0.53 + 0.47 * u),
    gb = b.gain * v * (0.53 + 0.47 * v);
  mesh.quad(3, a.base, a.tip, b.base, b.tip, b.color, ga, gb, u, v);
  mesh.stroke(a.tip, b.tip, 0.029 * scale, b.color === jade ? ice : b.color, 1.02 * ga, 1.02 * gb);
  const inner = blend(a.base, a.tip, 0.79),
    next = blend(b.base, b.tip, 0.79);
  mesh.stroke(inner, next, 0.012 * scale, sun, 0.69 * ga, 0.69 * gb);
  const far = blend(a.base, a.tip, 1.06 + 0.072 * (1 - u));
  const end = blend(b.base, b.tip, 1.06 + 0.072 * (1 - v));
  mesh.stroke(far, end, 0.013 * scale, b.color, 0.62 * ga, 0.62 * gb);
}
export class Ribbon {
  private samples: Blade[] = [];
  private action = "";
  sample(time: number, action: string, base: Vec3, tip: Vec3, color: Vec3, gain: number) {
    const prior = this.samples.at(-1);
    if (
      this.action !== action ||
      (prior && (time - prior.time > 0.045 || Math.hypot(...plus(tip, prior.tip, -1)) > 1.92))
    )
      this.reset();
    this.action = action;
    if (this.samples.at(-1)?.time === time) this.samples.pop();
    if (this.samples.length === 14) this.samples.shift();
    this.samples.push({ time, base: blend(base, tip, 0.22), tip, color, gain });
  }
  render(mesh: GlowMesh, time: number, scale = 1) {
    const samples = this.samples;
    const last = samples.at(-1);
    if (!last || time - last.time > 0.182) return;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 2] ?? samples[0],
        b = samples[i - 1],
        c = samples[i],
        d = samples[i + 1] ?? c;
      if (time - c.time > 0.182) continue;
      const mid = {
        time: (b.time + c.time) * 0.5,
        base: half(a, b, c, d, "base"),
        tip: half(a, b, c, d, "tip"),
        color: c.color,
        gain: (b.gain + c.gain) * 0.5,
      };
      panel(mesh, b, mid, time, scale);
      panel(mesh, mid, c, time, scale);
      const t = clamp((time - c.time) / 0.182);
      const seed = Math.round(c.time * 60) * 19;
      const end = plus(
        c.tip,
        [hash(seed) - 0.5, hash(seed + 1) - 0.13, hash(seed + 2) - 0.5],
        t * 0.53 * scale,
      );
      mesh.sprite(end, (0.014 + hash(seed + 3) * 0.033) * scale, c.color, c.gain * (1 - t));
    }
    const flare = last.gain * clamp(1 - (time - last.time) / 0.138);
    mesh.sprite(last.tip, 0.137 * scale, last.color, 0.96 * flare);
    if (last.color === jade) mesh.sprite(last.tip, 0.183, ice, flare, 2, 0.097);
  }
  reset() {
    this.samples.length = 0;
  }
}
