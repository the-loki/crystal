import { hasTag } from "@crystal/abilities";
import type { World } from "@crystal/core";
import type { CombatWarning } from "../fx/types.ts";
import { receive } from "./harm.ts";
import { arcContains, clamp, distance, move } from "./path.ts";
import { launch } from "./projectiles.ts";
import {
  type Actor,
  active,
  type Combatant,
  combatant,
  type Encounter,
  impact,
  intent,
  position,
  sound,
  type Turn,
} from "./world.ts";

function storm(s: Encounter, aim: { x: number; z: number }, phase: number): CombatWarning[] {
  const count = s.fury ? 5 : 3;
  return Array.from({ length: count }, (_, i) => {
    const q = { ...aim };
    if (i) move(q, 0.52 + ((i - 1) * Math.PI * 2) / (count - 1), 4.5);
    return {
      kind: "lightning",
      position: position(q),
      radius: s.fury ? 2.65 : 2.18,
      phase,
      stage: s.fury ? 2 : 1,
    };
  });
}

function range(world: World, s: Encounter, foe: Combatant): CombatWarning[] {
  const action = active(foe);
  if (!action) return [];
  const { skill, start } = action;
  const contact = foe.kit.skills.get(skill)?.windows?.[0].start;
  const age = foe.kit.tick - start;
  if (!contact || age > contact) return [];
  const phase = clamp(age / contact);
  const stage = s.fury ? 2 : 1;
  const p = foe.body;
  if (skill === "storm") return storm(s, world.require(foe.id, intent).aim, phase);
  if (skill === "slam") {
    const center = { x: p.x, z: p.z };
    move(center, p.yaw, 2.7);
    return [
      {
        kind: skill,
        source: position(p, 1.24),
        position: position(center),
        radius: s.fury ? 4.22 : 3.61,
        phase,
        stage,
      },
    ];
  }
  if (skill === "strike" || skill === "sweep")
    return [
      {
        kind: skill,
        source: position(p, 1.24),
        position: position(p),
        yaw: p.yaw,
        halfAngle: skill === "strike" ? 0.92 : 1.48,
        radius: skill === "strike" ? 2.35 : 5.3,
        phase,
        stage,
      },
    ];
  return [];
}
export function warnings(world: World, s: Encounter) {
  return s.foes.flatMap((id) => range(world, s, combatant(world, id)));
}
export function covers(w: CombatWarning, p: Actor) {
  const [x, , z] = w.position;
  if (w.halfAngle !== undefined)
    return arcContains({ x, z, yaw: w.yaw ?? 0 }, p, w.radius, w.halfAngle, p.radius);
  return distance(p, { x, z }) <= w.radius + 0.5 * p.radius;
}
export function strikes(step: Turn, s: Encounter, hero: Combatant) {
  for (const id of s.foes) {
    const foe = combatant(step.world, id);
    if (foe.body.dead >= 0 || !hasTag(foe.kit, "impact")) continue;
    if (active(foe)?.skill === "shoot") {
      launch(step, foe);
      continue;
    }
    let hit = false;
    for (const [i, w] of range(step.world, s, foe).entries()) {
      if (w.kind === "slam" || w.kind === "lightning") {
        const stage = s.fury ? 2 : 1;
        step.events.emit(impact, { kind: w.kind, position: w.position, radius: w.radius, stage });
        if (i === 0) sound(step, w.kind, foe.body);
        if (w.kind === "lightning") s.flash = step.tick;
      }
      if (!hit && covers(w, hero.body)) {
        receive(step, s, hero, foe, w.kind);
        hit = true;
      }
    }
  }
}
