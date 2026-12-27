import type { PhysicsOptions } from "./types.ts";
import { createWorld } from "./world/index.ts";

export type { CharacterOptions, CharacterState, WalkCommand } from "./character/config.ts";
export {
  interpolatePose,
  interpolateWheels,
  type Pose,
  pose,
  previousPose,
  previousWheels,
  vehicleState,
} from "./ecs/interpolate.ts";
export {
  bodyVelocity,
  characterState,
  collision,
  force,
  physicsSystem,
  staticBody,
} from "./ecs/system.ts";
export type * from "./types.ts";
export type * from "./vehicle/config.ts";
export { createPhysicsWorker } from "./worker/client.ts";
export { triangleMesh } from "./world/mesh.ts";

export function createPhysics(options: PhysicsOptions) {
  return createWorld(options, 0);
}
