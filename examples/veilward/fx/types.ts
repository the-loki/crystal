import type { Vec3 } from "@crystal/geometry";
import type { FoeInput } from "../foes/index.ts";
import type { HeroInput } from "../hero/index.ts";
export interface CombatProjectile {
  position: Vec3;
  velocity: Vec3;
  radius?: number;
  stage?: 1 | 2;
}
export interface CombatHit {
  kind:
    | "hit"
    | "block"
    | "hurt"
    | "slam"
    | "lightning"
    | "death"
    | "victory"
    | "launch"
    | "burst"
    | "heal"
    | "parry";
  position: Vec3;
  direction?: Vec3;
  power?: number;
  radius?: number;
  stage?: 1 | 2;
}
export interface CombatWarning {
  source?: Vec3;
  kind: "slam" | "lightning" | "sweep" | "strike";
  position: Vec3;
  radius: number;
  phase: number;
  yaw?: number;
  halfAngle?: number;
  stage?: 1 | 2;
}
export interface CombatStep {
  time: number;
  hero: HeroInput;
  foes: readonly FoeInput[];
  projectiles?: readonly CombatProjectile[];
  hits?: readonly CombatHit[];
  warnings?: readonly CombatWarning[];
}
