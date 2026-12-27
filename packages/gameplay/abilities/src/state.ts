import type { Entity } from "@crystal/core";
import { checkName } from "./loadout.ts";
import { type Abilities, type AbilityStep, abilityEvent } from "./model.ts";
import { isOpen, sync } from "./timing.ts";

function matches(value: string, parent: string) {
  return value === parent || value.startsWith(`${parent}.`);
}
export function inState(owner: Abilities, state: string) {
  return matches(owner.state, state);
}
export function* tags(owner: Abilities) {
  yield owner.state;
  yield* owner.tags;
  for (const { effect } of owner.effects.values()) if (effect.grants) yield* effect.grants;
  for (const { skill, start } of owner.active.values()) {
    const rule = owner.skills.get(skill);
    if (rule?.grants) yield* rule.grants;
    const age = owner.tick - start;
    if (rule?.windows)
      for (const window of rule.windows) {
        if (isOpen(window, age)) yield window.tag;
      }
  }
}
export function hasTag(owner: Abilities, tag: string) {
  for (const value of tags(owner)) if (matches(value, tag)) return true;
  return false;
}

export function changeState(step: AbilityStep, entity: Entity, state: string) {
  checkName(state);
  const owner = sync(step, entity);
  const { events } = step;
  if (!owner || owner.state === state) return false;
  const from = owner.state.split("."),
    to = state.split(".");
  let shared = 0;
  while (shared < from.length && from[shared] === to[shared]) shared++;
  for (let i = from.length; i > shared; i--)
    events.emit(abilityEvent, { entity, type: "exit", state: from.slice(0, i).join(".") });
  owner.state = state;
  for (let i = shared + 1; i <= to.length; i++)
    events.emit(abilityEvent, { entity, type: "enter", state: to.slice(0, i).join(".") });
  return true;
}
