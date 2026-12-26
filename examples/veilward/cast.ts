import { hasTag } from "@crystal/abilities";
import type { World } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import { clamp, confine, deltaYaw } from "./combat/path.ts";
import {
  type Actor,
  active,
  type Combatant,
  combatant,
  type Encounter,
  stageAge,
  ward,
} from "./combat/world.ts";
import type { FoeAction, FoeInput } from "./foes/index.ts";
import type { HeroAction, HeroInput } from "./hero/index.ts";
import { ease } from "./seals/gold.ts";
import { courts } from "./temple/ground.ts";

function smooth(p: Actor, time: number, t: number) {
  const a = p.previous;
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    time,
    position: [mix(a.x, p.x), mix(a.y, p.y), mix(a.z, p.z)] as Vec3,
    yaw: a.yaw + deltaYaw(a.yaw, p.yaw) * t,
    speed: mix(a.speed, p.speed),
    distance: mix(a.distance, p.distance),
  };
}
export const finale = 76;
export function finishing(s: Encounter) {
  return s.phase === "victory" && s.tick - s.ended < finale;
}
export function portrait(s: Encounter) {
  return s.phase === "down" || (s.phase === "victory" && !finishing(s));
}
function fallenYaw(s: Encounter, { x, z, yaw }: Actor) {
  // Keep the sword arm and camera on the open side of a railing or locked seal.
  const room = { x, z };
  confine(room, 3.95);
  if (s.courtClear < 0) room.z = Math.min(room.z, 12.15);
  else if (s.spanClear < 0) room.z = Math.min(room.z, 28.85);
  if (room.x === x && room.z === z) return yaw;
  return Math.atan2(room.x - x, room.z - z) + 1.48;
}
function knight(s: Encounter, hero: Combatant, time: number, t: number): HeroInput {
  if (s.phase === "title") return { time, position: [-0.33, 0, 16.91], yaw: 2.36 };
  const p = hero.body,
    base = smooth(p, time, t);
  const tick = s.tick - 1 + t;
  if (s.phase === "down") {
    const age = Math.max(0, tick - s.ended);
    const [x, y, z] = base.position;
    return {
      ...base,
      yaw: fallenYaw(s, p),
      position: [x, Math.max(0, y - 8 * (age / 60) ** 2), z],
      action: "down",
      phase: clamp(age / 63),
    };
  }
  if (s.phase === "victory" && !finishing(s)) {
    // The portrait faces back into the open court as the knight nears a wall.
    const [x, , z] = base.position;
    const dz = courts[1].z - z;
    const toward = Math.atan2(-x, dz) - 0.543;
    const yaw = base.yaw + deltaYaw(base.yaw, toward) * ease(3.1, 11.34, Math.hypot(x, dz));
    return { ...base, yaw, action: "victory", phase: clamp((tick - s.ended - finale) / 114) };
  }
  const skill = active(hero)?.skill;
  if (tick - s.riposte < 34)
    return { ...base, action: "parry", phase: clamp((tick - s.riposte) / 34) };
  if (skill && skill !== "parry") {
    const phase = stageAge(hero, t);
    if (skill === "jump" && phase > 0.86)
      return { ...base, action: "land", phase: clamp((phase - 0.86) / 0.14) };
    return { ...base, action: skill as HeroAction, phase };
  }
  if (hasTag(hero.kit, "guarding"))
    return { ...base, action: "guard", weight: skill ? clamp(stageAge(hero, t) * 5 + 0.32) : 1 };
  if (tick - p.hurt < 19) return { ...base, action: "hit", phase: clamp((tick - p.hurt) / 19) };
  return base;
}
function opponent(s: Encounter, foe: Combatant, time: number, t: number): FoeInput {
  const p = foe.body;
  const now = s.tick - 1 + t;
  const hit = 0.37 * clamp(1 - (now - p.hurt) / 11);
  const visible = s.phase !== "title" && !portrait(s) && (p.dead < 0 || now - p.dead < 109);
  const state: FoeInput = {
    ...smooth(p, time, t),
    hit,
    visible,
    stage: s.fury && p.slot === 5 ? 2 : 1,
  };
  if (p.dead >= 0) {
    const age = now - p.dead;
    const [x, y, z] = state.position;
    state.position = [x, y - clamp((age - 69) / 40) * (p.slot === 5 ? 4 : 2.8), z];
    return { ...state, action: "down", dead: true, phase: clamp(age / 62) };
  }
  const action = active(foe)?.skill;
  if (action) return { ...state, action: action as FoeAction, phase: stageAge(foe, t) };
  if (now - p.hurt < 20) return { ...state, action: "hit", phase: clamp((now - p.hurt) / 20) };
  return state;
}
export function cast(world: World, time: number, t: number) {
  const s = world.singleton(ward);
  const hero = knight(s, combatant(world, s.hero), time, t);
  const foes = s.foes.map((id) => opponent(s, combatant(world, id), time, t));
  return { hero, foes };
}
export type Cast = ReturnType<typeof cast>;
