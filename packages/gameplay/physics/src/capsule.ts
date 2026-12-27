import type Jolt from "jolt-physics";
import type { CharacterOptions } from "./character.ts";

export function capsule(J: typeof Jolt, engine: Jolt.JoltInterface, c: Required<CharacterOptions>) {
  const settings = new J.CharacterVirtualSettings();
  const half = c.height * 0.5 - c.radius;
  const position = new J.RVec3(...c.position);
  const rotation = new J.Quat(0, Math.sin(c.yaw * 0.5), 0, Math.cos(c.yaw * 0.5));
  const up = new J.Vec3(0, 1, 0),
    support = new J.Plane(up, -c.radius);
  try {
    settings.mShape = new J.CapsuleShape(half, c.radius);
    settings.mInnerBodyShape = new J.CapsuleShape(half, c.radius - 0.035);
    settings.mInnerBodyLayer = 0;
    settings.mShapeOffset.Set(0, c.height * 0.5, 0);
    settings.mMaxSlopeAngle = c.maxSlope;
    settings.mSupportingVolume = support;
    settings.mMass = c.mass;
    settings.mMaxStrength = c.strength;
    settings.mEnhancedInternalEdgeRemoval = true;
    const actor = new J.CharacterVirtual(settings, position, rotation, engine.GetPhysicsSystem());
    actor.SetUserData(c.id);
    return actor;
  } finally {
    for (const item of [settings, position, rotation, up, support]) J.destroy(item);
  }
}

export function context(
  J: typeof Jolt,
  engine: Jolt.JoltInterface,
  actor: Jolt.CharacterVirtual,
  c: Required<CharacterOptions>,
) {
  const extended = new J.ExtendedUpdateSettings();
  extended.mWalkStairsStepUp.Set(0, c.stepHeight, 0);
  extended.mStickToFloorStepDown.Set(0, -c.floorSnap, 0);
  const broad = new J.DefaultBroadPhaseLayerFilter(engine.GetObjectVsBroadPhaseLayerFilter(), 0);
  const objects = new J.DefaultObjectLayerFilter(engine.GetObjectLayerPairFilter(), 0);
  const bodies = new J.BodyFilter(),
    shapes = new J.ShapeFilter(),
    temp = engine.GetTempAllocator();
  const params = [broad, objects, bodies, shapes, temp] as const;
  const refresh = () => actor.RefreshContacts(...params);
  const update = (dt: number) =>
    actor.ExtendedUpdate(dt, engine.GetPhysicsSystem().GetGravity(), extended, ...params);
  function destroy() {
    for (const item of [actor, extended, broad, objects, bodies, shapes]) J.destroy(item);
  }
  return { refresh, update, destroy };
}
