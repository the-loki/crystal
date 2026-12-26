import type { Entity } from "@crystal/core";
import {
  type Abilities,
  type AbilityStep,
  type ActiveSkill,
  abilities,
  abilityEvent,
  type SkillWindow,
} from "./model.ts";
import { advanceEffects } from "./resources.ts";

export function isOpen(window: SkillWindow, age: number) {
  return window.start <= age && age < window.end;
}

export function windows(
  { events }: AbilityStep,
  entity: Entity,
  owner: Abilities,
  active: ActiveSkill,
  cancel = false,
) {
  const { skill, start } = active,
    age = owner.tick - start;
  const list = owner.skills.get(skill)?.windows;
  if (!list) return;
  for (const w of list) {
    if (cancel ? isOpen(w, age) : w.end === age)
      events.emit(abilityEvent, { type: "close", entity, skill, tag: w.tag });
  }
  if (!cancel)
    for (const w of list) {
      if (w.start === age) events.emit(abilityEvent, { type: "open", entity, skill, tag: w.tag });
    }
}

export function cancelSkill(step: AbilityStep, entity: Entity, skill: string, reason = "cancel") {
  const owner = sync(step, entity);
  const slot = owner?.skills.get(skill)?.slot ?? "body";
  const active = owner?.active.get(slot);
  if (!owner || !active || active.skill !== skill) return false;
  windows(step, entity, owner, active, true);
  owner.active.delete(slot);
  step.events.emit(abilityEvent, { type: "cancel", entity, skill, reason, slot });
  return true;
}

export function advance(step: AbilityStep, entity: number, owner: Abilities) {
  if (owner.tick === step.tick) return;
  owner.tick = step.tick;
  advanceEffects(step, entity, owner);
  for (const [skill, until] of owner.cooldowns)
    if (until <= step.tick) owner.cooldowns.delete(skill);
  for (const [slot, active] of owner.active) {
    windows(step, entity, owner, active);
    if (active.end > step.tick) continue;
    owner.active.delete(slot);
    step.events.emit(abilityEvent, { type: "finish", entity, skill: active.skill, slot });
  }
}

// A game can hit an entity in an input system registered before the scheduled update.
export function sync(step: AbilityStep, entity: Entity) {
  const owner = step.world.get(entity, abilities);
  if (owner) advance(step, entity, owner);
  return owner;
}
