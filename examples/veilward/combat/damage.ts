import { adjust, cancelSkill, changeState, hasTag } from "@crystal/abilities";
import type { Vec3 } from "@crystal/geometry";
import { arcContains, distance, heading } from "./path.ts";
import {
  active,
  type Combatant,
  combatant,
  type Encounter,
  impact,
  position,
  reachable,
  sound,
  type Turn,
} from "./world.ts";

export function interrupt(step: Turn, target: Combatant, ticks: number) {
  const cast = active(target);
  if (cast) cancelSkill(step, target.id, cast.skill, "stun");
  target.body.stun = step.tick + ticks;
  target.body.speed = 0;
}
export function toward(yaw: number): Vec3 {
  return [Math.sin(yaw), 0, Math.cos(yaw)];
}

export const comboSteps = 130;

export function wound(
  step: Turn,
  s: Encounter,
  hero: Combatant,
  foe: Combatant,
  amount: number,
  gain: number,
) {
  const p = foe.body;
  if (p.dead >= 0) return;
  const dead = adjust(foe.kit, "health", -amount) === 0;
  p.hurt = step.tick;
  const boss = p.slot === 5;
  const location = position(p, boss ? 1.72 : 1.12);
  if (step.tick - s.lastHit >= comboSteps) s.combo = 0;
  s.best = Math.max(++s.combo, s.best);
  s.lastHit = step.tick;
  if (gain) adjust(hero.kit, "energy", gain + (dead ? 12 : 0));
  const direction = toward(heading(hero.body, p));
  if (dead) {
    interrupt(step, foe, 0);
    changeState(step, foe.id, "fallen");
    p.dead = step.tick;
    s.kills++;
    step.events.emit(impact, {
      kind: "death",
      position: location,
      direction,
      power: boss ? 1.65 : 1,
    });
    sound(step, "kill", p);
  } else {
    if (amount >= 46 && !boss) interrupt(step, foe, 20);
    step.events.emit(impact, {
      kind: "hit",
      position: location,
      direction,
      power: amount > 40 ? 1.23 : 0.86,
    });
    sound(step, "hit", p);
  }
}

export const burstRadius = 7.4;
const swings = [
  { power: 23, reach: 2.14, angle: 1.02 },
  { power: 32, reach: 2.28, angle: 1.24 },
  { power: 48, reach: 2.55, angle: 1.98 },
] as const;
export function bladeContacts(step: Turn, s: Encounter, hero: Combatant) {
  if (step.tick - s.lastHit >= comboSteps) s.combo = 0;
  if (!hasTag(hero.kit, "impact")) return;
  const skill = active(hero)?.skill;
  const p = hero.body;
  if (skill === "heal") {
    step.events.emit(impact, { kind: "heal", position: position(p, 1.1) });
    return;
  }
  const burst = skill === "burst";
  if (burst) {
    s.flash = step.tick;
    step.events.emit(impact, { kind: "burst", position: position(p, 0.02), radius: burstRadius });
  }
  const swing = swings[s.chain - 1];
  for (const id of s.foes) {
    const foe = combatant(step.world, id),
      q = foe.body;
    if (q.dead >= 0 || !reachable(s, q.slot) || q.y > 2) continue;
    if (burst) {
      if (distance(p, q) <= burstRadius + q.radius) wound(step, s, hero, foe, 138, 0);
    } else if (swing && arcContains(p, q, swing.reach, swing.angle, q.radius)) {
      wound(step, s, hero, foe, swing.power, 13);
    }
  }
}
