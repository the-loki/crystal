import type Jolt from "jolt-physics";
import type { Contact, PhysicsOptions } from "../types.ts";
import type { State } from "./index.ts";

type Watched = { a: number; b: number; first: Jolt.BodyID; second: Jolt.BodyID; active: boolean };

export function watch(
  bodies: ReadonlyMap<number, Jolt.Body>,
  pairs: PhysicsOptions["watchContacts"],
) {
  const watched = new Map<string, Watched>();
  for (const [x, y] of pairs ?? []) {
    const [a, b] = x < y ? [x, y] : [y, x];
    const first = bodies.get(a);
    const second = bodies.get(b);
    if (!first || !second || a === b) throw new Error(`Invalid contact pair ${a}, ${b}`);
    watched.set(`${a}:${b}`, { a, b, first: first.GetID(), second: second.GetID(), active: false });
  }
  return Array.from(watched.values()).sort((l, r) => l.a - r.a || l.b - r.b);
}

export function pollContacts({ system, tick, watched, actors }: State, contacts: Contact[]) {
  for (const pair of watched) {
    const active =
      actors.get(pair.a)?.touches(pair.b) ||
      actors.get(pair.b)?.touches(pair.a) ||
      system.WereBodiesInContact(pair.first, pair.second);
    if (active === pair.active) continue;
    pair.active = active;
    contacts.push({ tick, a: pair.a, b: pair.b, type: active ? "begin" : "end" });
  }
}
