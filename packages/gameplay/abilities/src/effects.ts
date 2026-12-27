import type { Entity } from "@crystal/core";
import { checkName, checkNames, steps } from "./loadout.ts";
import { type Abilities, type AbilityStep, abilityEvent, type Effect } from "./model.ts";
import { pulse } from "./resources.ts";
import { hasTag } from "./state.ts";
import { cancelSkill, sync } from "./timing.ts";

function validate(owner: Abilities, effect: Effect) {
  checkName(effect.id);
  if (effect.duration !== undefined) steps(effect.duration);
  if (effect.every !== undefined) steps(effect.every, 1);
  if (effect.duration === 0 && (effect.grants?.length || effect.every))
    throw RangeError("Instant effects cannot grant tags or repeat");
  for (const list of [effect.grants, effect.blockedBy, effect.cancelSlots]) {
    checkNames(list);
  }
  if (effect.delta)
    for (const [key, delta] of Object.entries(effect.delta)) {
      if (!Object.hasOwn(owner.resources, key) || !Number.isFinite(delta))
        throw RangeError("Invalid resource change");
    }
}

export function applyEffect(step: AbilityStep, entity: Entity, effect: Effect) {
  const owner = sync(step, entity);
  if (!owner) return false;
  validate(owner, effect);
  const blocked = effect.blockedBy?.find((t) => hasTag(owner, t));
  if (blocked) {
    step.events.emit(abilityEvent, { entity, type: "resist", effect: effect.id, detail: blocked });
    return false;
  }
  const end = effect.duration === undefined ? null : step.tick + effect.duration;
  const entry = { effect: structuredClone(effect), start: step.tick, end };
  if (effect.cancelSlots)
    for (const slot of effect.cancelSlots) {
      const active = owner.active.get(slot);
      if (active) cancelSkill(step, entity, active.skill, effect.id);
    }
  pulse(owner, effect);
  const type = effect.duration !== 0 && owner.effects.has(effect.id) ? "refresh" : "apply";
  if (effect.duration !== 0) owner.effects.set(effect.id, entry);
  step.events.emit(abilityEvent, { entity, type, effect: effect.id });
  return true;
}

export function removeEffect(step: AbilityStep, entity: Entity, effect: string) {
  if (!sync(step, entity)?.effects.delete(effect)) return false;
  step.events.emit(abilityEvent, { entity, type: "remove", effect });
  return true;
}
