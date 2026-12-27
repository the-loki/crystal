import type { Optional, Plugin, Step } from "@crystal/core";
import { abilities, type SkillRequest, skillRequest } from "./model.ts";
import { activate } from "./skills.ts";
import { advance } from "./timing.ts";

export function abilitySystem(): Plugin<SkillRequest>;
export function abilitySystem<Input>(
  select: (input: Input) => Optional<SkillRequest>,
): Plugin<Input>;
export function abilitySystem<Input>(
  select?: (input: Input) => Optional<SkillRequest>,
): Plugin<Input> {
  function begin(step: Step<Input>) {
    step.world.query(abilities).each((entity, data) => advance(step, entity, data));
  }
  function run(step: Step<Input>) {
    const { world, inputs, events } = step;
    const pending: SkillRequest[] = [];
    for (const input of inputs) {
      const request = select ? select(input) : (input as SkillRequest);
      if (request) pending.push(request);
    }
    for (const { value } of events.read(skillRequest)) pending.push(value);
    const priority = (request: SkillRequest) =>
      world.get(request.entity, abilities)?.skills.get(request.skill)?.priority ?? 0;
    pending.sort((a, b) => a.entity - b.entity || priority(b) - priority(a));
    for (const request of pending) activate(step, request);
  }
  return {
    name: "abilities",
    systems: [
      { phase: "input", run: begin },
      { phase: "update", run },
    ],
  };
}
