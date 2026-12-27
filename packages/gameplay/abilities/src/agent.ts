import { inputCommand, inspectComponent, operation, schema as s } from "@crystal/agent";
import type { Entity, World } from "@crystal/core";
import { abilities, type Skill, type SkillRequest } from "./model.ts";
import { cooldownLeft, explain } from "./skills.ts";
import { tags } from "./state.ts";
import { isOpen } from "./timing.ts";

const input = s.object({
  entity: s.integer({ minimum: 1 }),
  skill: s.string({ minLength: 1, maxLength: 96 }),
});

function describe(rule: Skill) {
  return {
    duration: rule.duration,
    slot: rule.slot ?? "body",
    priority: rule.priority ?? 0,
    cooldown: rule.cooldown ?? 0,
    cost: rule.cost ?? {},
    requires: rule.requires ?? [],
    blockedBy: rule.blockedBy ?? [],
    grants: rule.grants ?? [],
    interrupts: rule.interrupts ?? [],
    windows: rule.windows?.map(({ tag, start, end }) => ({ tag, start, end })) ?? [],
  };
}

export function abilityOperations(
  host: { world: World; send(request: SkillRequest): unknown },
  allow?: (entity: Entity, skill: string) => boolean,
) {
  return [
    inspectComponent(host.world, abilities, {
      id: "ability.state",
      summary:
        "Inspect skills, resources, tags, active windows, effects and last rejection by entity",
      project(owner) {
        const cooldowns = Array.from(owner.cooldowns.keys(), (skill) => [
          skill,
          cooldownLeft(owner, skill),
        ]);
        return {
          tick: owner.tick,
          state: owner.state,
          tags: [...new Set(tags(owner))],
          skills: [...owner.skills.keys()],
          resources: owner.resources,
          limits: owner.limits,
          active: Array.from(owner.active, ([slot, active]) => {
            const age = owner.tick - active.start;
            const windows = owner.skills.get(active.skill)?.windows?.filter((w) => isOpen(w, age));
            return {
              slot,
              ...active,
              windows: windows?.map((w) => ({ tag: w.tag, remaining: w.end - age })) ?? [],
            };
          }),
          effects: Array.from(owner.effects, ([id, { start, end }]) => ({ id, start, end })),
          cooldowns: Object.fromEntries(cooldowns),
          ...(owner.lastRejection && { lastRejection: owner.lastRejection }),
        };
      },
    }),
    operation({
      id: "ability.explain",
      permission: "debug",
      summary: "Check current activation rules and the first blocker without spending resources",
      input,
      run({ entity, skill }) {
        const owner = host.world.get(entity, abilities);
        if (!owner) throw Error("No ability component");
        const reason = explain(owner, skill);
        const rule = owner.skills.get(skill);
        return {
          tick: owner.tick,
          ready: !reason,
          rule: rule ? describe(rule) : null,
          ...reason,
        };
      },
    }),
    inputCommand(host, {
      id: "ability.use",
      summary: "Queue a granted skill for the next fixed tick, subject to game rules",
      input,
      command(request) {
        const { entity, skill } = request;
        if (
          !host.world.get(entity, abilities)?.skills.has(skill) ||
          (allow && !allow(entity, skill))
        )
          throw Error("Skill unavailable");
        return { entity, skill };
      },
    }),
  ];
}
