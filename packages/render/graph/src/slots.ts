import type { Pass } from "./index.ts";

export interface Lifetime {
  name: string;
  first: number;
  last: number;
}

export function lifetimes<T>(passes: readonly Pass<T>[], outputs: readonly string[]) {
  const external = new Set(outputs);
  const ranges = new Map<string, Lifetime>();
  passes.forEach((pass, index) => {
    for (const name of pass.writes ?? []) {
      if (!external.has(name)) ranges.set(name, { name, first: index, last: index });
    }
    for (const name of pass.reads ?? []) {
      const range = ranges.get(name);
      if (range) range.last = index;
    }
  });
  return ranges;
}

export function allocate(
  ranges: ReadonlyMap<string, Lifetime>,
  formats: Readonly<Record<string, string>>,
  dormant: ReadonlySet<string>,
) {
  const slots: { format: string; until: number }[] = [];
  for (const name of Object.keys(formats)) {
    if (!ranges.has(name) && !dormant.has(name)) throw Error(`Not a transient resource: ${name}`);
  }
  const assigned = [];
  for (const range of ranges.values()) {
    if (!Object.hasOwn(formats, range.name)) continue;
    const format = formats[range.name];
    let slot = slots.findIndex((s) => s.format === format && s.until < range.first);
    if (slot < 0) slot = slots.length;
    slots[slot] = { format, until: range.last };
    assigned.push({ ...range, slot });
  }
  return assigned;
}
