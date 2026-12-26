import { abilityEvent, adjust, explain, hasTag, skillRequest } from "@crystal/abilities";
import type { Optional } from "@crystal/core";
import type { WardInput } from "../controls/index.ts";
import { blades } from "./loadouts.ts";
import { clamp, confine, deltaYaw, distance, heading, move } from "./path.ts";
import {
  type Actor,
  active,
  announce,
  type Combatant,
  combatant,
  type Encounter,
  fighter,
  nearest,
  sound,
  stageAge,
  type Turn,
} from "./world.ts";

export function accept(step: Turn, s: Encounter, input: WardInput) {
  switch (input.type) {
    case "move":
      s.left = input.left;
      s.forward = input.forward;
      return;
    case "look":
      s.target = undefined;
      s.pitch = clamp(s.pitch + input.pitch, -0.69, 0.53);
      s.yaw += input.yaw;
      return;
    case "lock":
      s.target = s.target ? undefined : nearest(s, step.world, 25)?.id;
      return;
    case "attack":
    case "parry":
      if (input.type === "attack") s.attack = input.down;
      else s.guard = input.down;
      if (!input.down) return;
      break;
    case "heal":
    case "jump":
    case "burst":
    case "dodge":
      break;
    default:
      return;
  }
  s.buffer = { name: input.type, expires: step.tick + 12 };
}
function recoverStamina(step: Turn, hero: Combatant) {
  const action = active(hero)?.skill;
  if (action === "dodge" || action === "jump") return;
  const rate = hasTag(hero.kit, "guarding") ? 5 : 19;
  adjust(hero.kit, "stamina", rate * step.dt);
}
function chooseSkill(step: Turn, s: Encounter, hero: Combatant) {
  const request =
    s.buffer.name && s.buffer.expires >= s.tick
      ? s.buffer.name
      : s.attack && !s.guard
        ? "attack"
        : "";
  if (!request || s.tick < hero.body.stun) return;
  if (request === "heal" && hero.kit.resources.health >= 100) {
    announce(s, "HEALTH FULL", 58);
    s.buffer.name = "";
    return;
  }
  const combo = s.tick - s.slash < 79 ? s.chain : 0;
  const skill = request === "attack" ? blades[combo % 3] : request;
  const blocked = explain(hero.kit, skill);
  if (blocked && (blocked.reason === "busy" || blocked.reason === "cooldown")) return;
  s.buffer.name = "";
  step.events.emit(skillRequest, { entity: s.hero, skill });
}
export function prepareKnight(step: Turn, s: Encounter, hero: Combatant) {
  const { kit, body } = hero;
  if (s.target) {
    const target = step.world.require(s.target, fighter);
    if (target.dead >= 0 || distance(body, target) > 30) s.target = nearest(s, step.world, 21)?.id;
  }
  if (s.target) {
    const target = step.world.require(s.target, fighter);
    s.yaw += clamp(deltaYaw(s.yaw, heading(body, target)) * 0.17, -0.102, 0.102);
    s.pitch *= 0.91;
  }
  if (s.guard && kit.resources.stamina > 2 && s.tick >= body.stun) kit.tags.add("guarding");
  else kit.tags.delete("guarding");
  recoverStamina(step, hero);
  chooseSkill(step, s, hero);
}

function focus(s: Encounter, step: Turn, hero: Combatant, limit: number): Optional<Actor> {
  const target = s.target ? combatant(step.world, s.target) : nearest(s, step.world, limit);
  if (!target) return;
  if (distance(target.body, hero.body) > limit + target.body.radius) return;
  return target.body;
}
function direction(s: Encounter) {
  return s.yaw + Math.atan2(s.left, s.forward);
}
function begin(step: Turn, s: Encounter, hero: Combatant, skill: string) {
  const { body } = hero;
  if (skill.startsWith("attack")) {
    s.chain = Number(skill.at(-1));
    s.slash = s.tick;
    const target = focus(s, step, hero, 4.25);
    if (target) body.yaw = heading(body, target);
    sound(step, s.chain === 1 ? "slash1" : s.chain === 2 ? "slash2" : "slash3");
    return;
  }
  switch (skill) {
    case "dodge":
      body.roll = s.forward || s.left ? direction(s) : s.yaw + Math.PI;
      body.yaw = body.roll;
      s.rolls++;
      sound(step, "roll");
      break;
    case "jump":
      sound(step, "jump");
      break;
    case "burst":
      s.bursts++;
      sound(step, "burst");
      break;
    case "parry": {
      const enemy = focus(s, step, hero, 12);
      body.yaw = enemy ? heading(body, enemy) : s.yaw;
      break;
    }
  }
}
export function knightEvents(step: Turn, s: Encounter, hero: Combatant) {
  for (const { value } of step.events.read(abilityEvent)) {
    if (value.entity !== s.hero) continue;
    if (value.type === "start") begin(step, s, hero, value.skill);
    if (value.type === "reject" && value.reason === "resource") {
      announce(
        s,
        value.skill === "heal"
          ? "NO FLASKS"
          : value.skill === "burst"
            ? "BUILD RESONANCE"
            : "LOW STAMINA",
        58,
      );
    }
    if (value.type === "open" && value.skill === "heal") {
      adjust(hero.kit, "health", 56);
      sound(step, "heal");
      announce(s, "LIFE RESTORED", 62);
    }
  }
}

function advanceBlade(step: Turn, s: Encounter, hero: Combatant, t: number) {
  const { body } = hero;
  const target = focus(s, step, hero, 4.3);
  let travel = target?.slot === 5 ? 0.031 : 0.055;
  if (target) {
    const gap = distance(body, target) - target.radius;
    travel = clamp(gap - 1.15, 0, 0.1);
    if (t < 0.42) body.yaw += clamp(deltaYaw(body.yaw, heading(body, target)), -0.22, 0.22);
  }
  if (t < 0.53) move(body, body.yaw, travel * Math.sin((t / 0.53) * Math.PI));
}
function walk(step: Turn, s: Encounter, hero: Combatant, weight: number) {
  const { body } = hero;
  const amount = clamp(Math.hypot(s.left, s.forward));
  const guard = hasTag(hero.kit, "guarding");
  const stride = amount * (guard ? 2.7 : 6.22) * weight;
  body.speed += (stride - body.speed) * (stride > body.speed ? 0.17 : 0.31);
  const yaw = direction(s);
  let toward = yaw;
  if (s.target && guard) toward = s.yaw;
  else if (!amount) toward = body.yaw;
  body.yaw += clamp(deltaYaw(body.yaw, toward), -0.29, 0.29);
  if (body.speed < 0.02) body.speed = 0;
  move(body, amount ? yaw : body.yaw, body.speed * step.dt);
}
export function advanceKnight(step: Turn, s: Encounter, hero: Combatant) {
  const { body } = hero,
    skill = active(hero)?.skill;
  const t = stageAge(hero);
  body.y = 0;
  if (s.tick < body.stun) body.speed = 0;
  else if (skill === "dodge") {
    body.speed = 0;
    move(body, body.roll, 0.224 * Math.sin(t * Math.PI));
  } else if (skill === "jump") {
    const a = clamp(t / 0.86);
    body.y = 6.8 * a * (1 - a);
    if (hero.kit.tick - (active(hero)?.start ?? 0) === 49) sound(step, "land");
    walk(step, s, hero, 0.94);
  } else if (skill?.startsWith("attack")) {
    body.speed = 0;
    advanceBlade(step, s, hero, t);
  } else if (skill === "heal" || skill === "burst" || (skill === "parry" && t < 0.53)) {
    body.speed = 0;
  } else walk(step, s, hero, 1);
  confine(body, body.radius);
  const before = body.distance;
  body.distance += distance(body, body.previous);
  if (
    body.y === 0 &&
    body.speed > 1 &&
    Math.floor(before / 1.51) !== Math.floor(body.distance / 1.51)
  )
    sound(step, "step");
}
