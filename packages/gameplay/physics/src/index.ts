import type { PhysicsOptions } from "./types.ts";
import { createWorld } from "./world.ts";

export type { CharacterOptions, CharacterState, WalkCommand } from "./character.ts";
export { createPhysicsWorker } from "./client.ts";
export {
  bodyVelocity,
  characterState,
  collision,
  force,
  physicsSystem,
  pose,
  staticBody,
  vehicleState,
} from "./ecs.ts";
export {
  interpolatePose,
  interpolateWheels,
  type Pose,
  previousPose,
  previousWheels,
} from "./interpolate.ts";
export { triangleMesh } from "./terrain.ts";
export type * from "./types.ts";
export type * from "./vehicle.ts";
export function createPhysics(options: PhysicsOptions) {
  return createWorld(options, 0);
}
