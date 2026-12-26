import type { Vec3 } from "@crystal/geometry";
import { energy } from "./light.ts";
import type { GlowMesh } from "./mesh.ts";
import type { CombatWarning } from "./types.ts";
export function warning(
  mesh: GlowMesh,
  { kind, stage, position, yaw = 0, halfAngle, radius, phase }: CombatWarning,
) {
  const sector = kind === "sweep" || kind === "strike";
  const limit = halfAngle ?? (kind === "sweep" ? 1.48 : 0.92);
  const arc = sector ? Math.min(Math.PI, limit) : Math.PI;
  const color = energy(stage);
  const n = sector ? 28 : 56;
  const strength = Math.max(0.01, Math.min(1, phase));
  const [x, h, z] = position;
  const y = h + 0.026;
  const center: Vec3 = [x, y, z];
  function rim(t: number): Vec3 {
    const a = yaw + arc * (2 * t - 1);
    return [x + Math.sin(a) * radius, y, z + Math.cos(a) * radius];
  }
  let prev = rim(0);
  for (let i = 1; i <= n; i++) {
    const current = rim(i / n);
    mesh.quad(
      sector ? 5 : 4,
      center,
      prev,
      center,
      current,
      color,
      strength,
      strength,
      (i - 1) / n,
      i / n,
    );
    prev = current;
  }
}
