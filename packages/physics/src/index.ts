import type { PhysicsOptions } from "./types.ts";
import { createWorld } from "./world.ts";

export { createPhysicsWorker } from "./client.ts";
export { collision, force, physicsSystem, pose, staticBody } from "./ecs.ts";
export { interpolatePose, type Pose, previousPose } from "./interpolate.ts";
export { triangleMesh } from "./terrain.ts";
export type * from "./types.ts";
export function createPhysics(options: PhysicsOptions) {
  return createWorld(options, 0);
}
