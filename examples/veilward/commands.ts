import { abilityOperations } from "@crystal/abilities/agent";
import {
  type Engine,
  operation,
  replayOperations,
  schema as spec,
  type World,
} from "@crystal/engine";
import type { WardMix } from "./audio/index.ts";
import { blades } from "./combat/loadouts.ts";
import { distance } from "./combat/path.ts";
import { projectiles } from "./combat/projectiles.ts";
import { warnings } from "./combat/threats.ts";
import {
  active,
  combatant,
  type Encounter,
  reachable,
  stageAge,
  unit,
  ward,
} from "./combat/world.ts";
import { type WardInput, wardCommand } from "./controls/index.ts";
import { foeSpecs } from "./foes/pose.ts";
import { wardRank } from "./hud/layout.ts";

export function mix(world: World): WardMix {
  const s = world.singleton(ward),
    hero = combatant(world, s.hero);
  return {
    phase: s.phase,
    stage: s.stage,
    speed: hero.body.speed,
    health: unit(hero),
    bossPhase: s.stage === "warden" ? (s.fury ? 2 : 1) : 0,
    time: s.tick / 60,
  };
}
function actor(world: World, id: number) {
  const who = combatant(world, id);
  const { x, y, z, yaw, speed, dead } = who.body;
  return {
    id,
    x,
    y,
    z,
    yaw,
    speed,
    dead: dead >= 0,
    ...who.kit.resources,
    action: active(who)?.skill ?? "",
    progress: stageAge(who),
  };
}
export function state(world: World) {
  const s = world.singleton(ward);
  const {
    phase,
    stage,
    tick,
    elapsed,
    hud,
    yaw,
    pitch,
    target,
    combo,
    best,
    kills,
    deaths,
    bursts,
    rolls,
    parries,
    fury,
    message,
  } = s;
  return {
    phase,
    stage,
    tick,
    elapsed,
    hud,
    yaw,
    pitch,
    ...(target && { target }),
    combo,
    best,
    kills,
    deaths,
    bursts,
    rolls,
    parries,
    fury,
    message,
    ...(phase === "victory" && { rank: wardRank(elapsed, deaths, best) }),
    hero: actor(world, s.hero),
    opponents: s.foes.flatMap((id, slot) =>
      reachable(s, slot) ? [{ id, slot, health: unit(combatant(world, id)) }] : [],
    ),
  };
}
function foe(world: World, slot: number) {
  const s = world.singleton(ward);
  const hero = combatant(world, s.hero);
  const id = s.foes[slot],
    p = actor(world, id);
  return {
    ...foeSpecs[slot],
    ...p,
    slot,
    available: !p.dead && reachable(s, slot),
    range: distance(p, hero.body),
  };
}

function selectable(s: Encounter, id: number, skill: string) {
  if (s.hero !== id || s.phase !== "play") return false;
  if (!skill.startsWith("attack")) return true;
  const combo = s.tick + 1 - s.slash < 79 ? s.chain : 0;
  return skill === blades[combo % 3];
}

function sendSkill(engine: Engine<WardInput>, skill: string) {
  const type = skill.startsWith("attack") ? "attack" : skill;
  switch (type) {
    case "attack":
    case "parry": {
      const result = engine.send({ type, down: true });
      engine.send({ type, down: false });
      return result;
    }
    case "jump":
    case "dodge":
    case "burst":
    case "heal":
      return engine.send({ type });
    default:
      throw Error("Skill unavailable");
  }
}

export function wardOperations(engine: Engine<WardInput>, stats: () => unknown) {
  const world = engine.world;
  return [
    ...replayOperations(engine, { scene: "veilward/v1", input: wardCommand, maxTicks: 10800 }),
    ...abilityOperations({ world, send: ({ skill }) => sendSkill(engine, skill) }, (id, skill) =>
      selectable(world.singleton(ward), id, skill),
    ),
    operation({
      id: "ward.input",
      permission: "write",
      summary:
        "Send a player action to the next fixed tick. Start first. Movement and held buttons persist. Positive forward follows the camera, positive left goes left.",
      input: spec.object({ action: wardCommand }),
      run: ({ action }) => engine.send(action),
    }),
    operation({
      id: "ward.state",
      permission: "read",
      summary:
        "Read the stage, hero, lock, current opponents, combo, deaths and elapsed seconds. Positions in meters, angles in radians.",
      input: spec.object({}),
      run: () => state(world),
    }),
    operation({
      id: "ward.foe",
      permission: "read",
      summary:
        "Inspect a sentry (0 to 2), wing (3 or 4) or the timekeeper (5). Returns meters to the knight and active skill progress.",
      input: spec.object({ slot: spec.integer({ minimum: 0, maximum: 5 }) }),
      run: ({ slot }) => foe(world, slot),
    }),
    operation({
      id: "ward.threats",
      permission: "debug",
      summary:
        "Read the active damage sectors, impact circles, progress to contact and flying projectiles at this tick.",
      input: spec.object({}),
      run: () => ({
        warnings: warnings(world, world.singleton(ward)),
        projectiles: projectiles(world),
      }),
    }),
    operation({
      id: "ward.stats",
      permission: "debug",
      summary:
        "Inspect the sanctuary draw list, vegetation, animated meshes, rain, capacity and dropped effects.",
      input: spec.object({}),
      run: stats,
    }),
  ];
}
