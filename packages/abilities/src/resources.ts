import type { Entity } from "@crystal/core";
import { type Abilities, type AbilityStep, abilityEvent, type Effect } from "./model.ts";

export function adjust(owner: Abilities, key: string, delta: number) {
  if (!Object.hasOwn(owner.resources, key) || !Number.isFinite(delta))
    throw RangeError("Invalid resource change");
  const limit = Object.hasOwn(owner.limits, key) ? owner.limits[key] : Number.MAX_VALUE;
  const next = Math.max(0, Math.min(limit, owner.resources[key] + delta));
  owner.resources[key] = next;
  return next;
}

export function pulse(owner: Abilities, effect: Effect) {
  if (effect.delta)
    for (const [key, delta] of Object.entries(effect.delta)) adjust(owner, key, delta);
}

export function advanceEffects(step: AbilityStep, entity: Entity, owner: Abilities) {
  for (const [effect, entry] of owner.effects) {
    if (entry.end !== null && entry.end <= step.tick) {
      owner.effects.delete(effect);
      step.events.emit(abilityEvent, { entity, type: "expire", effect });
    } else if (
      entry.effect.every &&
      step.tick > entry.start &&
      (step.tick - entry.start) % entry.effect.every === 0
    ) {
      pulse(owner, entry.effect);
      step.events.emit(abilityEvent, { entity, type: "pulse", effect });
    }
  }
}
