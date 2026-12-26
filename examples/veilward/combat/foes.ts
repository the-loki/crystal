import { skillRequest } from "@crystal/abilities";
import { clamp, confine, deltaYaw, distance, heading, move } from "./path.ts";
import {
  type Actor,
  active,
  type Combatant,
  combatant,
  type Encounter,
  intent,
  sound,
  stageAge,
  type Turn,
  unit,
} from "./world.ts";

const first = ["sweep", "slam", "sweep", "storm"] as const,
  second = ["storm", "slam", "sweep", "sweep", "storm", "slam"] as const;
function awake(s: Encounter, p: Actor) {
  if (s.stage === "court") return p.slot < 4 && s.tick - s.entered >= [0, 84, 164, 76][p.slot];
  if (s.stage === "bridge") return p.slot === 4 && s.tick - s.entered >= 35;
  return s.stage === "warden" && p.slot === 5;
}

function attack(s: Encounter, foe: Combatant, d: number, index: number) {
  if (foe.body.slot < 3) return d <= 2.19 ? "strike" : "";
  if (foe.body.slot < 5) return d <= 17.8 ? "shoot" : "";
  if (!s.fury && unit(foe) <= 0.53) return "awaken";
  const choices = s.fury ? second : first;
  const select = choices[index % choices.length];
  if (select === "storm") return select;
  if (d > (select === "slam" ? 5.75 : 4.84)) return "";
  return select;
}

export function prepareFoes(step: Turn, s: Encounter, hero: Combatant) {
  for (const id of s.foes) {
    const foe = combatant(step.world, id),
      p = foe.body;
    if (p.dead >= 0 || p.stun > s.tick || active(foe) || !awake(s, p)) continue;
    const plan = step.world.require(id, intent);
    if (s.tick < plan.next || s.tick < s.nextStrike) continue;
    const skill = attack(s, foe, distance(hero.body, p), plan.pattern);
    const yaw = heading(p, hero.body);
    if (!skill || Math.abs(deltaYaw(p.yaw, yaw)) > 0.35) continue;
    p.yaw = yaw;
    p.speed = 0;
    plan.aim = { x: hero.body.x, z: hero.body.z };
    if (skill === "awaken") {
      s.fury = true;
      plan.pattern = 0;
      sound(step, "awaken");
    } else {
      plan.pattern++;
      sound(step, skill === "shoot" ? "charge" : skill, p);
    }
    step.events.emit(skillRequest, { entity: id, skill });
    const gap = p.slot === 5 ? (s.fury ? 8 : 19) : p.slot >= 3 ? 59 : 32;
    plan.next = s.tick + (foe.kit.skills.get(skill)?.duration ?? 0) + gap;
    s.nextStrike = s.tick + 32;
  }
}

function approach(step: Turn, s: Encounter, p: Actor, target: Actor) {
  const d = distance(p, target);
  const angle = heading(p, target);
  p.yaw += clamp(deltaYaw(p.yaw, angle), -0.118, 0.118);
  const boss = p.slot === 5,
    wing = p.slot === 3 || p.slot === 4;
  const margin = boss ? 3.1 : wing ? 8.6 : 1.67;
  const speed = boss ? (s.fury ? 4.98 : 3.4) : wing ? 1.95 : 2.88;
  let direction = p.yaw,
    stride = speed * clamp((d - margin) * 1.7);
  if (wing && d < 10 && d > 3) {
    direction += Math.PI * 0.5 * Math.sin(s.elapsed * 1.01 + p.slot);
    stride = 1.2;
  }
  p.speed += (stride - p.speed) * 0.26;
  move(p, direction, p.speed * step.dt);
  if (wing) {
    const bridge = p.slot === 4;
    p.z = bridge ? clamp(p.z, 20, 30.55) : clamp(p.z, -8, 10);
    p.x = clamp(p.x, bridge ? -3.1 : -8, bridge ? 3.1 : 8);
  }
  if (boss) p.z = Math.max(37.68, p.z);
}

function separate(a: Actor, b: Actor) {
  const overlap = a.radius + b.radius + 0.1 - distance(a, b);
  if (overlap <= 0) return;
  const angle = heading(a, b);
  const weight = a.slot === -1 ? 0.26 : b.slot === 5 ? 0.94 : 0.5;
  move(a, angle, -overlap * weight);
  move(b, angle, overlap * (1 - weight));
}

function ascend(foe: Combatant) {
  const p = foe.body,
    t = clamp((stageAge(foe) - 0.17) / 0.64);
  p.y = 2.87 * Math.sin(t * Math.PI);
  if (t <= 0 || t >= 1) {
    p.y = 0;
    return;
  }
  const angle = p.yaw + Math.PI + (Math.sin(p.yaw) > 0.5 ? -0.54 : 0.63);
  move(p, angle, 0.219 * Math.sin(Math.PI * t));
  p.z = Math.max(p.z, 38);
  const d = Math.hypot(p.x, p.z - 54);
  if (d > 16.35) {
    p.x *= 16.35 / d;
    p.z = 54 + ((p.z - 54) * 16.35) / d;
  }
}
function stagger(p: Actor) {
  const [dx, dz] = p.displacement;
  if (!dx && !dz) return;
  p.x += dx;
  p.z += dz;
  if (p.slot === 5) p.z = Math.max(37.68, p.z);
  p.displacement[0] = Math.abs(dx) > 0.001 ? dx * 0.88 : 0;
  p.displacement[1] = Math.abs(dz) > 0.001 ? dz * 0.88 : 0;
}
export function advanceFoes(step: Turn, s: Encounter, hero: Combatant) {
  const bodies = [hero.body];
  for (const id of s.foes) {
    const foe = combatant(step.world, id),
      p = foe.body;
    if (p.dead >= 0) continue;
    if (!awake(s, p) || active(foe) || s.tick < p.stun) p.speed = 0;
    else approach(step, s, p, hero.body);
    if (active(foe)?.skill === "awaken") ascend(foe);
    stagger(p);
    if (p.y < 1.8) for (const other of bodies) separate(other, p);
    bodies.push(p);
  }
  for (const body of bodies) {
    confine(body, body.radius);
    if (body !== hero.body) body.distance += distance(body, body.previous);
  }
}
