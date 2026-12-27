import { validateCharacters } from "../character/config.ts";
import type { BodyOptions, PhysicsOptions, Shape } from "../types.ts";
import { validateVehicles } from "../vehicle/config.ts";
import { meshBytes, validateMesh } from "./mesh.ts";

export const maxBodies = 10240;

function finite(value: number) {
  return Number.isFinite(value) && Number.isFinite(Math.fround(value));
}

function positive(value: number, name: string) {
  if (!finite(value) || Math.fround(value) <= 0) throw new RangeError(`${name} must be positive`);
}

export function vector(value: readonly number[], name: string) {
  if (!Array.isArray(value) || value.length !== 3 || !Array.from(value).every(finite)) {
    throw new RangeError(`${name} must contain three finite numbers`);
  }
}

function validateShape(shape: Shape) {
  switch (shape.type) {
    case "mesh":
      return validateMesh(shape);
    case "capsule":
      positive(shape.halfHeight, "halfHeight");
      positive(shape.radius, "radius");
      break;
    case "sphere":
      positive(shape.radius, "radius");
      break;
    case "box":
      vector(shape.halfExtents, "halfExtents");
      for (const length of shape.halfExtents) positive(length, "halfExtents");
      break;
    default:
      throw new TypeError("Unknown physics shape");
  }
}

export function validateRotation(q: readonly number[]) {
  if (
    !Array.isArray(q) ||
    q.length !== 4 ||
    !Array.from(q).every(finite) ||
    Math.abs(Math.hypot(...q) - 1) > 0.0001
  ) {
    throw new RangeError("Rotation must be a unit quaternion");
  }
}

export function validateBody(body: BodyOptions) {
  if (!Number.isInteger(body.id) || body.id < 0 || body.id > 0xffffffff) {
    throw new RangeError("Body id must be a uint32");
  }
  if (!["static", "dynamic", "kinematic"].includes(body.motion))
    throw new TypeError("Invalid motion");
  if (body.shape.type === "mesh" && (body.motion !== "static" || body.mass !== undefined))
    throw Error("A triangle mesh must be static with no mass");
  if (
    body.reportVelocity !== undefined &&
    (typeof body.reportVelocity !== "boolean" || (body.reportVelocity && body.motion === "static"))
  )
    throw RangeError("Velocity reporting requires a non-static body");
  validateShape(body.shape);
  vector(body.position, "position");
  if (body.velocity !== undefined) vector(body.velocity, "velocity");
  if (body.angularVelocity !== undefined) vector(body.angularVelocity, "angularVelocity");
  if (body.rotation !== undefined) validateRotation(body.rotation);
  if (body.mass !== undefined) positive(body.mass, "mass");
  if (body.friction !== undefined && (!finite(body.friction) || body.friction < 0))
    throw new RangeError("Invalid friction");
  if (
    body.restitution !== undefined &&
    (!finite(body.restitution) || body.restitution < 0 || body.restitution > 1)
  )
    throw new RangeError("Invalid restitution");
}

export function validateOptions(options: PhysicsOptions) {
  if (options.bodies.length + (options.characters?.length ?? 0) > maxBodies)
    throw RangeError("Jolt body capacity exceeded");
  if (options.timeStep !== undefined) positive(options.timeStep, "timeStep");
  if (options.gravity !== undefined) vector(options.gravity, "gravity");
  meshBytes(options.bodies);
  if (options.vehicles) validateVehicles(options.vehicles, options.bodies);
  const ids = new Set<number>();
  for (const body of options.bodies) {
    validateBody(body);
    if (ids.has(body.id)) throw new Error(`Duplicate body id ${body.id}`);
    ids.add(body.id);
  }
  if (options.characters) {
    validateCharacters(options.characters, ids, options.gravity);
    for (const actor of options.characters) vector(actor.position, "character position");
  }
}

export function validateCount(count: number) {
  if (!Number.isInteger(count) || count < 0 || count > 600) {
    throw new RangeError("Step count must be an integer from 0 to 600");
  }
}
