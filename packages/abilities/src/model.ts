import { component, type Entity, event, type Nullable, type Step } from "@crystal/core";

export type AbilityStep = Pick<Step<unknown>, "world" | "events" | "tick">;

export interface SkillWindow {
  tag: string;
  start: number;
  end: number;
}
export interface Skill {
  requires?: readonly string[];
  blockedBy?: readonly string[];
  interrupts?: readonly string[];
  grants?: readonly string[];
  windows?: readonly SkillWindow[];
  duration: number;
  slot?: string;
  priority?: number;
  cooldown?: number;
  cost?: Readonly<Record<string, number>>;
}
export interface Loadout {
  state?: string;
  tags?: readonly string[];
  skills?: Readonly<Record<string, Skill>>;
  resources?: Readonly<Record<string, number>>;
  limits?: Readonly<Record<string, number>>;
}
export interface SkillRequest {
  entity: Entity;
  skill: string;
}
export interface Rejection {
  reason: "required" | "blocked" | "missing" | "unknown" | "busy" | "resource" | "cooldown";
  detail?: string;
  remaining?: number;
}
export interface ActiveSkill {
  readonly skill: string;
  readonly start: number;
  readonly end: number;
}
export interface Effect {
  id: string;
  duration?: number;
  every?: number;
  grants?: readonly string[];
  blockedBy?: readonly string[];
  cancelSlots?: readonly string[];
  delta?: Readonly<Record<string, number>>;
}
export interface ActiveEffect {
  readonly effect: Effect;
  readonly start: number;
  readonly end: Nullable<number>;
}
export interface Abilities {
  readonly effects: Map<string, ActiveEffect>;
  tick: number;
  state: string;
  readonly tags: Set<string>;
  readonly resources: Record<string, number>;
  readonly limits: Readonly<Record<string, number>>;
  readonly skills: ReadonlyMap<string, Skill>;
  readonly active: Map<string, ActiveSkill>;
  readonly cooldowns: Map<string, number>;
  lastRejection?: Rejection & { skill: string; tick: number };
}
export const abilities = component<Abilities>("abilities");
export type AbilityEvent =
  | { entity: Entity; type: "apply" | "expire" | "refresh" | "pulse" | "remove"; effect: string }
  | { entity: Entity; type: "resist"; effect: string; detail: string }
  | { entity: Entity; type: "exit" | "enter"; state: string }
  | (SkillRequest & { type: "start" | "finish"; slot: string })
  | (SkillRequest & { type: "open" | "close"; tag: string })
  | (SkillRequest & { type: "cancel"; reason: string; slot: string })
  | (SkillRequest & { type: "reject" } & Rejection);
export const abilityEvent = event<AbilityEvent>("abilities.event");
export const skillRequest = event<SkillRequest>("abilities.request");
