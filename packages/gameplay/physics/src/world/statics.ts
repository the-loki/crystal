import type Jolt from "jolt-physics";
import type { BodyOptions, StaticBody, StaticChanges } from "../types.ts";
import { addBody } from "./bodies.ts";
import type { State } from "./index.ts";
import { validateBody } from "./validate.ts";

function definition(input: StaticBody): BodyOptions {
  for (const key of [
    "motion",
    "mass",
    "sensor",
    "velocity",
    "angularVelocity",
    "continuous",
    "reportVelocity",
    "plane2D",
  ])
    if (key in input) throw TypeError(`Invalid static collider property: ${key}`);
  const body = { ...input, motion: "static" } as const;
  validateBody(body);
  return body;
}

function validate(world: State, { add = [], remove = [] }: StaticChanges) {
  if (world.system.GetNumBodies() + add.length > world.system.GetMaxBodies())
    throw RangeError("Jolt body capacity exceeded");
  const ids = new Set<number>();
  for (const id of remove) {
    if (ids.has(id)) throw Error(`Duplicate removal: ${id}`);
    if (!world.statics.has(id)) throw Error(`Unknown static body ${id}`);
    ids.add(id);
  }
  const fresh = new Set<number>();
  return Array.from(add, (input) => {
    const body = definition(input);
    const id = body.id;
    if (fresh.has(id) || world.bodies.has(id) || (world.statics.has(id) && !ids.has(id)))
      throw Error(`Duplicate body id ${id}`);
    fresh.add(id);
    return body;
  });
}

export function removeBody(api: Jolt.BodyInterface, body: Jolt.Body) {
  const id = body.GetID();
  api.RemoveBody(id);
  api.DestroyBody(id);
}

function stage({ J, api }: State, defs: BodyOptions[]) {
  const added = new Map<number, Jolt.Body>();
  try {
    for (const body of defs) added.set(body.id, addBody(J, api, body));
    return added;
  } catch (error) {
    for (const body of added.values()) removeBody(api, body);
    throw error;
  }
}

export function updateStatics(world: State, changes: StaticChanges) {
  const defs = validate(world, changes);
  const { J, api, statics } = world;
  const broad = new J.BroadPhaseLayerFilter();
  const object = new J.ObjectLayerFilter();
  const box = new J.AABox();
  const margin = new J.Vec3(0.05, 0.05, 0.05);
  function wake(body: Jolt.Body) {
    box.SetEmpty();
    box.EncapsulateAABox(body.GetWorldSpaceBounds());
    box.ExpandBy(margin);
    api.ActivateBodiesInAABox(box, broad, object);
  }
  try {
    const added = stage(world, defs);
    for (const id of changes.remove ?? []) {
      const body = statics.get(id);
      if (!body) continue;
      wake(body);
      removeBody(api, body);
      statics.delete(id);
    }
    for (const [id, body] of added) {
      statics.set(id, body);
      wake(body);
    }
  } finally {
    for (const item of [margin, box, object, broad]) J.destroy(item);
  }
}
