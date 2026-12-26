import type { Nullable } from "@crystal/core";
import type { RayHit, Vec3 } from "./types.ts";
import { vector } from "./validate.ts";
import type { State } from "./world.ts";

export function castRay({ J, system }: State, origin: Vec3, direction: Vec3): Nullable<RayHit> {
  vector(origin, "origin");
  vector(direction, "direction");
  if (!Math.fround(Math.hypot(...direction))) throw new RangeError("Ray direction cannot be zero");
  const ray = new J.RRayCast();
  ray.mOrigin.Set(...origin);
  ray.mDirection.Set(...direction);
  const settings = new J.RayCastSettings();
  const closest = new J.CastRayClosestHitCollisionCollector();
  const broad = new J.BroadPhaseLayerFilter();
  const object = new J.ObjectLayerFilter();
  const bodies = new J.BodyFilter();
  const shapes = new J.ShapeFilter();
  try {
    system.GetNarrowPhaseQuery().CastRay(ray, settings, closest, broad, object, bodies, shapes);
    if (!closest.HadHit()) return null;
    const hit = closest.mHit;
    const body = system.GetBodyLockInterfaceNoLock().TryGetBody(hit.mBodyID);
    const p = ray.GetPointOnRay(hit.mFraction);
    const n = body.GetWorldSpaceSurfaceNormal(hit.mSubShapeID2, p);
    return {
      id: body.GetUserData() >>> 0,
      fraction: hit.mFraction,
      position: [p.GetX(), p.GetY(), p.GetZ()],
      normal: [n.GetX(), n.GetY(), n.GetZ()],
    };
  } finally {
    for (const resource of [shapes, bodies, object, broad, closest, settings, ray])
      J.destroy(resource);
  }
}
