import { hasTag } from "@crystal/abilities";
import type { World } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import { project } from "./camera.ts";
import { finale } from "./cast.ts";
import { comboSteps } from "./combat/damage.ts";
import { clamp, distance } from "./combat/path.ts";
import { boltContact } from "./combat/projectiles.ts";
import { covers } from "./combat/threats.ts";
import {
  type Actor,
  active,
  type Combatant,
  combatant,
  stageAge,
  unit,
  ward,
} from "./combat/world.ts";
import type { Menu } from "./controls/bindings.ts";
import type { CombatStep } from "./fx/types.ts";
import type { HudState } from "./hud/layout.ts";

function action(hero: Combatant, stroke: number): HudState["action"] {
  const button = active(hero)?.skill;
  const progress = stageAge(hero);
  if (button?.startsWith("attack")) return { button: "attack", stroke, progress, window: false };
  if (button === "parry" || (!button && hasTag(hero.kit, "guarding")))
    return {
      button: "parry",
      progress: button ? progress : 1,
      window: hasTag(hero.kit, "perfect"),
    };
  if (button === "dodge" || button === "burst" || button === "heal" || button === "jump")
    return { button, progress, window: hasTag(hero.kit, "evading") };
}

type Hazards = Pick<CombatStep, "warnings" | "projectiles">;

function incoming(hero: Actor, m: Float32Array, { warnings, projectiles }: Hazards) {
  let best: HudState["danger"];
  function consider(source: Vec3, phase: number) {
    if (best && best.phase >= phase) return;
    const at = project(m, source);
    if (at && at.x > 0.015 && at.x < 0.985 && at.y > 0.015 && at.y < 0.985) return;
    const x = source[0] - hero.x,
      z = source[2] - hero.z;
    // Normalizing the ground projections keeps pitch and aspect out of the bearing.
    const side = (m[0] * x + m[8] * z) / Math.hypot(m[0], m[8]);
    const front = (m[3] * x + m[11] * z) / Math.hypot(m[3], m[11]);
    best = { angle: Math.atan2(side, front), phase };
  }
  if (warnings)
    for (const w of warnings) {
      if (w.source && covers(w, hero)) consider(w.source, w.phase);
    }
  if (projectiles)
    for (const shot of projectiles) {
      const t = boltContact(hero, shot, 0.81);
      if (t !== undefined) consider(shot.position, 1 - t / 0.81);
    }
  return best;
}

export function display(
  world: World,
  heads: Vec3[],
  matrix: Float32Array,
  width: number,
  height: number,
  time: number,
  menu: Menu,
  hazards?: Hazards,
): HudState {
  const s = world.singleton(ward);
  const hero = combatant(world, s.hero);
  const meter = hero.kit.resources;
  const { phase, stage, hud, elapsed, kills, deaths, best, combo, message } = s;
  const targets: HudState["targets"][number][] = [];
  for (const [slot, id] of s.foes.entries()) {
    const foe = combatant(world, id);
    const lock = s.target === id,
      boss = slot === 5;
    if (phase !== "play" || foe.body.dead >= 0) continue;
    const range = distance(hero.body, foe.body);
    if (!lock && range > (boss ? 22 : 12.5)) continue;
    const at = heads[slot];
    const spot = project(matrix, [at[0], at[1] + (boss ? 1.565 : 0.565), at[2]]);
    if (!spot || spot.x < 0.027 || spot.x > 0.973 || spot.y < 0 || spot.y > 0.91) continue;
    targets.push({
      x: spot.x * width,
      y: spot.y * height,
      health: unit(foe),
      lock,
      boss,
      range,
      hit: clamp(1 - (s.tick - foe.body.hurt) / 14),
    });
  }
  return {
    ...menu,
    phase,
    stage,
    hud,
    time,
    elapsed,
    combo,
    comboRemaining: combo ? clamp(1 - (s.tick - s.lastHit) / comboSteps) : 0,
    action: phase === "play" ? action(hero, s.chain) : undefined,
    best,
    kills,
    deaths,
    message,
    targets,
    health: unit(hero),
    energy: meter.energy * 0.01,
    stamina: meter.stamina * 0.01,
    flasks: meter.flasks,
    danger:
      phase === "play" && hud && !menu.paused && hazards
        ? incoming(hero.body, matrix, hazards)
        : undefined,
    damage: clamp(1 - (s.tick - hero.body.hurt) / 27),
    parry: clamp(1 - (s.tick - s.riposte) / 32),
    flash: clamp((s.expires - s.tick) / 18),
    ...(phase === "victory" && {
      salute: { age: Math.max(0, time - (s.ended + finale) / 60), parries: s.parries },
    }),
    ...(stage === "warden" && {
      boss: { health: unit(combatant(world, s.foes[5])), stage: s.fury ? 2 : 1 },
    }),
  };
}
