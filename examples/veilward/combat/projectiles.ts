import { component, type Entity, type World } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import { foeSockets } from "../foes/pose.ts";
import type { CombatProjectile } from "../fx/types.ts";
import { receive } from "./harm.ts";
import { clamp } from "./path.ts";
import {
  type Actor,
  type Combatant,
  combatant,
  type Encounter,
  impact,
  intent,
  position,
  sound,
  stageAge,
  type Turn,
} from "./world.ts";

interface Bolt {
  owner: Entity;
  position: Vec3;
  velocity: Vec3;
  age: number;
}
const bolt = component<Bolt>("veilward.bolt");
export function clearShots(world: World) {
  world.query(bolt).each((id) => world.defer(() => world.destroy(id)));
}
export function projectiles(world: World) {
  const result: CombatProjectile[] = [];
  world
    .query(bolt)
    .each((_, { position, velocity }) => result.push({ position, velocity, radius: 0.18 }));
  return result;
}
export function launch(step: Turn, foe: Combatant) {
  const p = foe.body,
    aim = step.world.require(foe.id, intent).aim;
  const { origin } = foeSockets(p.slot, {
    position: position(p),
    yaw: p.yaw,
    time: step.tick * step.dt,
    action: "shoot",
    phase: stageAge(foe),
  });
  const x = aim.x - origin[0],
    y = 0.89 - origin[1],
    z = aim.z - origin[2];
  const scale = 13.2 / Math.max(0.02, Math.hypot(x, y, z));
  const velocity: Vec3 = [x * scale, y * scale, z * scale];
  step.world.set(step.world.create(), bolt, { owner: foe.id, position: origin, velocity, age: 0 });
  step.events.emit(impact, { kind: "launch", position: origin, direction: velocity });
  sound(step, "launch", p);
}

export function boltContact(p: Actor, shot: CombatProjectile, dt: number) {
  const [x, y, z] = shot.position;
  const [dx, dy, dz] = shot.velocity;
  const t = clamp(((p.x - x) * dx + (p.z - z) * dz) / Math.max(0.00001, dx * dx + dz * dz), 0, dt);
  const vertical = y + dy * t - p.y;
  const hit =
    vertical >= -0.12 &&
    vertical <= 1.94 &&
    Math.hypot(x + dx * t - p.x, z + dz * t - p.z) <= p.radius + (shot.radius ?? 0.18);
  if (hit) return t;
}

export function fly(step: Turn, s: Encounter, hero: Combatant) {
  const { world, dt } = step;
  const p = hero.body;
  world.query(bolt).each((id, b) => {
    const [x, y, z] = b.position;
    const [dx, dy, dz] = b.velocity;
    const hit = boltContact(p, b, dt) !== undefined;
    b.position = [x + dx * dt, y + dy * dt, z + dz * dt];
    if (hit) receive(step, s, hero, combatant(world, b.owner), "bolt");
    if (hit || ++b.age > 144 || b.position[1] < 0) world.defer(() => world.destroy(id));
  });
}
