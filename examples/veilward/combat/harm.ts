import { adjust, hasTag } from "@crystal/abilities";
import { interrupt, toward, wound } from "./damage.ts";
import { deltaYaw, heading } from "./path.ts";
import {
  announce,
  type Combatant,
  type Encounter,
  impact,
  position,
  sound,
  type Turn,
} from "./world.ts";

export type Hazard = "strike" | "bolt" | "slam" | "sweep" | "lightning";
const counter: Record<Hazard, string> = {
  strike: "Parry as the sword comes down",
  bolt: "Face the bolt and parry on contact",
  slam: "Jump as the axe hits the ground",
  sweep: "Jump over the sweeping blade",
  lightning: "Roll clear of the lightning marks",
};
const values = { strike: 16, bolt: 13, slam: 33, sweep: 24, lightning: 26 };

export function receive(step: Turn, s: Encounter, hero: Combatant, enemy: Combatant, kind: Hazard) {
  const { kit, body: p } = hero;
  if (hasTag(kit, "evading") || s.tick - p.hurt < 28 || kit.resources.health <= 0) return;
  if (p.y > 0.61 && (kind === "slam" || kind === "sweep")) return;
  const yaw = heading(p, enemy.body);
  const facing = Math.abs(deltaYaw(p.yaw, yaw)) < 1.7;
  const direction = toward(yaw);
  const location = position(p, 1.15);
  if (facing && hasTag(kit, "perfect") && kind !== "lightning") {
    s.parries++;
    s.riposte = s.tick;
    const boss = enemy.body.slot === 5;
    if (enemy.body.dead < 0) {
      interrupt(step, enemy, boss ? 43 : 61);
      if (boss) {
        const a = yaw + (enemy.body.x <= 0 ? 1 : -1) * 1.14;
        enemy.body.displacement = [Math.sin(a) * 0.48, Math.cos(a) * 0.48];
      }
      wound(step, s, hero, enemy, boss ? 85 : 56, 28);
    }
    step.events.emit(impact, { kind: "parry", position: location, direction });
    sound(step, "parry");
    announce(s, "PERFECT GUARD", 50);
    return;
  }
  const block =
    facing && kind !== "lightning" && hasTag(kit, "guarding") && kit.resources.stamina >= 16;
  const cost = values[kind] + (s.fury ? 4 : 0);
  p.hurt = s.tick;
  if (block) {
    adjust(kit, "stamina", -cost);
    adjust(kit, "health", -Math.floor(cost * 0.16));
    adjust(kit, "energy", 7);
    step.events.emit(impact, { kind: "block", position: location, direction });
    sound(step, "guard");
  } else {
    s.combo = 0;
    adjust(kit, "health", -cost);
    if (kind === "slam" || kind === "lightning") interrupt(step, hero, 14);
    step.events.emit(impact, { kind: "hurt", position: location, direction, power: cost / 22 });
    sound(step, "hurt");
  }
  if (kit.resources.health <= 0) announce(s, counter[kind]);
}
