import type { Abilities, Loadout, Skill } from "./model.ts";

export function checkName(id: string) {
  if (
    typeof id !== "string" ||
    !id ||
    id.length > 96 ||
    id.split(".").some((part) => !part || part.trim() !== part)
  )
    throw RangeError("Expected a nonempty name of up to 96 characters");
}
export function checkNames(list: readonly string[] = []) {
  if (!Array.isArray(list)) throw TypeError("Expected an array of names");
  for (const name of list) checkName(name);
}

function checkWindows({ windows, duration }: Skill) {
  if (windows === undefined) return;
  if (!Array.isArray(windows)) throw TypeError("Expected an array of windows");
  const ends = new Map<string, number>();
  for (const { tag, start, end } of [...windows].sort((a, b) => a.start - b.start)) {
    checkName(tag);
    steps(start);
    steps(end, start + 1);
    if (end > duration || start < (ends.get(tag) ?? 0))
      throw RangeError("Invalid or overlapping skill windows");
    ends.set(tag, end);
  }
}

export function steps(n: number, min = 0) {
  if (!Number.isSafeInteger(n) || n < min || n > 0xffffffff) throw RangeError("Invalid step count");
}

function checkResource(name: string, value: number) {
  checkName(name);
  if (!Number.isFinite(value) || value < 0)
    throw RangeError("Resources must be finite and nonnegative");
}
export function loadout(options: Loadout = {}): Abilities {
  const { state = "idle", tags = [] } = options;
  checkName(state);
  checkNames(tags);
  const resources = { ...options.resources };
  for (const [key, value] of Object.entries(resources)) checkResource(key, value);
  const limits = { ...options.limits };
  for (const [key, limit] of Object.entries(limits)) {
    checkResource(key, limit);
    if (!Object.hasOwn(resources, key) || limit < resources[key])
      throw RangeError("Invalid resource limit");
  }
  const skills = new Map(Object.entries(structuredClone(options.skills ?? {})));
  for (const [id, rule] of skills) {
    checkName(id);
    checkName(rule.slot ?? "body");
    for (const list of [rule.requires, rule.blockedBy, rule.grants, rule.interrupts]) {
      checkNames(list);
    }
    steps(rule.duration, 1);
    checkWindows(rule);
    steps(rule.cooldown ?? 0);
    if (!Number.isSafeInteger(rule.priority ?? 0)) throw RangeError("Invalid priority");
    for (const [key, cost] of Object.entries(rule.cost ?? {})) {
      if (!Object.hasOwn(resources, key)) throw Error(`Unknown resource ${key}`);
      checkResource(key, cost);
    }
  }
  return {
    state,
    tags: new Set(tags),
    resources,
    limits,
    skills,
    effects: new Map(),
    active: new Map(),
    cooldowns: new Map(),
    tick: 0,
  };
}
