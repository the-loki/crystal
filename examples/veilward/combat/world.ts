import { type Abilities, abilities } from "@crystal/abilities";
import { component, type Entity, event, type Optional, type Step, type World } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import { type CueKind, chime, type WardMix } from "../audio/mix.ts";
import type { WardInput } from "../controls/index.ts";
import { foeSpecs } from "../foes/pose.ts";
import type { CombatHit } from "../fx/types.ts";
import { adversary, swordbearer } from "./loadouts.ts";
import { clamp, distance, type Point } from "./path.ts";

export type Turn = Step<WardInput>;
type Stage = WardMix["stage"];
export function pose(x: number, z: number, yaw = 0) {
  return { x, y: 0, z, yaw, speed: 0, distance: 0 };
}
function actor(slot: number, x: number, z: number) {
  const start = pose(x, z, slot < 0 ? 0 : Math.PI);
  return {
    ...start,
    previous: { ...start },
    slot,
    radius: slot < 0 ? 0.42 : foeSpecs[slot].radius,
    hurt: -200,
    stun: -200,
    dead: -1,
    roll: 0,
    displacement: [0, 0] as [number, number],
  };
}
export type Actor = ReturnType<typeof actor>;
export const fighter = component<Actor>("veilward.fighter");
export const intent = component<{ next: number; pattern: number; aim: Point }>("veilward.intent");
export const impact = event<CombatHit>("veilward.impact");

export function encounter(hero: Entity, foes: Entity[]) {
  return {
    hero,
    foes,
    entered: 0,
    courtClear: -1,
    spanClear: -1,
    nextStrike: 0,
    fury: false,
    phase: "title" as WardMix["phase"],
    stage: "approach" as Stage,
    tick: 0,
    elapsed: 0,
    ended: 0,
    hud: true,
    revision: 0,
    yaw: 0,
    pitch: 0,
    previousYaw: 0,
    previousPitch: 0,
    target: undefined as Optional<Entity>,
    forward: 0,
    left: 0,
    attack: false,
    guard: false,
    buffer: { name: "", expires: 0 },
    chain: 0,
    slash: -200,
    lastStep: 0,
    combo: 0,
    best: 0,
    lastHit: -500,
    kills: 0,
    deaths: 0,
    parries: 0,
    rolls: 0,
    bursts: 0,
    riposte: -500,
    flash: -500,
    message: "",
    expires: 0,
  };
}
export type Encounter = ReturnType<typeof encounter>;
export const ward = component<Encounter>("veilward.session");
export interface Combatant {
  id: Entity;
  body: Actor;
  kit: Abilities;
}
export function combatant(world: World, id: Entity): Combatant {
  return { id, body: world.require(id, fighter), kit: world.require(id, abilities) };
}
export function unit(a: Combatant) {
  return a.kit.resources.health / a.kit.limits.health;
}
export function active(a: Combatant) {
  return a.kit.active.get("body");
}
export function stageAge(a: Combatant, alpha = 1) {
  const action = active(a);
  if (!action) return 0;
  return clamp((a.kit.tick - action.start + alpha - 1) / (action.end - action.start));
}
export function position({ x, z }: Point, y = 0): Vec3 {
  return [x, y, z];
}

export function sound(step: Turn, kind: CueKind, place?: Point, power = 1) {
  let pan = 0;
  if (place) {
    const s = step.world.singleton(ward),
      p = step.world.require(s.hero, fighter);
    pan = clamp(
      ((p.x - place.x) * Math.cos(s.yaw) + (place.z - p.z) * Math.sin(s.yaw)) * 0.12,
      -1,
      1,
    );
    power *= clamp(1 - distance(p, place) * 0.022, 0.36, 1);
  }
  step.events.emit(chime, { kind, pan, power });
}
export function announce(s: Encounter, words: string, length = 92) {
  s.message = words;
  s.expires = s.tick + length;
}

const formation = [
  [0.25, -4.9],
  [4.2, 0.6],
  [-4.2, 2.4],
  [0.3, 7.3],
  [0, 28.4],
  [0, 55.6],
] as const;
export function resetActors(world: World, s: Encounter) {
  world.set(s.hero, fighter, actor(-1, 0, -26)).set(s.hero, abilities, swordbearer());
  for (const [slot, id] of s.foes.entries()) {
    const [x, z] = formation[slot];
    world
      .set(id, fighter, actor(slot, x, z))
      .set(id, abilities, adversary(slot))
      .set(id, intent, { next: 0, pattern: 0, aim: { x, z } });
  }
}
export function startWard(world: World) {
  const id = world.create();
  const s = encounter(
    world.create(),
    formation.map(() => world.create()),
  );
  world.set(id, ward, s);
  resetActors(world, s);
  return s;
}
export function reachable(s: Encounter, slot: number) {
  if (s.stage === "approach" || s.stage === "court") return slot < 4;
  if (s.stage === "bridge") return slot === 4;
  return slot === 5;
}
export function nearest(s: Encounter, world: World, limit = 20): Optional<Combatant> {
  const p = world.require(s.hero, fighter);
  let best: Optional<Combatant>;
  for (const id of s.foes) {
    const opponent = combatant(world, id);
    if (opponent.body.dead >= 0 || !reachable(s, opponent.body.slot)) continue;
    const d = distance(p, opponent.body) - opponent.body.radius;
    if (d < limit) {
      best = opponent;
      limit = d;
    }
  }
  return best;
}
