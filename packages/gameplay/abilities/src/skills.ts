import type { Optional } from "@crystal/core";

import {
  type Abilities,
  type AbilityStep,
  abilityEvent,
  type Rejection,
  type SkillRequest,
} from "./model.ts";
import { hasTag } from "./state.ts";
import { cancelSkill, sync, windows } from "./timing.ts";

export function cooldownLeft(owner: Abilities, skill: string) {
  return Math.max(0, (owner.cooldowns.get(skill) ?? 0) - owner.tick);
}

export function explain(owner: Abilities, skill: string): Optional<Rejection> {
  const rule = owner.skills.get(skill);
  if (!rule) return { reason: "unknown" };
  const blocked = rule.blockedBy?.find((t) => hasTag(owner, t));
  if (blocked) return { reason: "blocked", detail: blocked };
  const missing = rule.requires?.find((t) => !hasTag(owner, t));
  if (missing) return { reason: "required", detail: missing };
  const remaining = cooldownLeft(owner, skill);
  if (remaining) return { reason: "cooldown", remaining };
  const active = owner.active.get(rule.slot ?? "body");
  if (active && (active.start === owner.tick || !rule.interrupts?.includes(active.skill)))
    return { reason: "busy", detail: active.skill };
  if (rule.cost)
    for (const [key, cost] of Object.entries(rule.cost)) {
      if (owner.resources[key] < cost) return { reason: "resource", detail: key };
    }
}

export function activate(step: AbilityStep, { entity, skill }: SkillRequest) {
  const owner = sync(step, entity);
  if (!owner) {
    step.events.emit(abilityEvent, { type: "reject", entity, skill, reason: "missing" });
    return;
  }

  const rejection = explain(owner, skill);
  if (rejection) {
    owner.lastRejection = { tick: step.tick, skill, ...rejection };
    step.events.emit(abilityEvent, { type: "reject", entity, skill, ...rejection });
    return;
  }
  const rule = owner.skills.get(skill);
  if (!rule) return;
  if (rule.cost) for (const [key, cost] of Object.entries(rule.cost)) owner.resources[key] -= cost;
  const slot = rule.slot ?? "body";
  if (rule.cooldown) owner.cooldowns.set(skill, step.tick + rule.cooldown);
  const previous = owner.active.get(slot);
  if (previous) cancelSkill(step, entity, previous.skill, skill);
  const active = { skill, start: step.tick, end: step.tick + rule.duration };
  owner.active.set(slot, active);
  step.events.emit(abilityEvent, { type: "start", entity, skill, slot });
  windows(step, entity, owner, active);
}
