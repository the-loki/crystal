import type { Nullable } from "@crystal/core";
import type { Ray, RayHit, RayOptions, Vec3 } from "../types.ts";
import type { State } from "./index.ts";
import { vector } from "./validate.ts";

export function casts(world: State, rays: readonly Ray[]) {
  if (!Array.isArray(rays) || rays.length > 256) throw RangeError("Expected up to 256 rays");
  return rays.map(({ origin, direction, ...options }) =>
    castRay(world, origin, direction, options),
  );
}

export function castRay(
  world: State,
  origin: Vec3,
  direction: Vec3,
  options: RayOptions = {},
): Nullable<RayHit> {
  const { J, system } = world;
  const ignored = options.exclude;
  const except =
    ignored === undefined ? undefined : (world.bodies.get(ignored) ?? world.statics.get(ignored));
  if (ignored !== undefined && !except) throw RangeError("Unknown excluded body");
  vector(origin, "origin");
  vector(direction, "direction");
  if (!Math.fround(Math.hypot(...direction))) throw new RangeError("Ray direction cannot be zero");
  const ray = new J.RRayCast();
  ray.mOrigin.Set(...origin);
  ray.mDirection.Set(...direction);
  const settings = new J.RayCastSettings();
  if (options.backFaces) settings.SetBackFaceMode(J.EBackFaceMode_CollideWithBackFaces);
  const closest = new J.CastRayClosestHitCollisionCollector();
  const broad = new J.BroadPhaseLayerFilter();
  const object = new J.ObjectLayerFilter();
  const bodies = except ? new J.IgnoreSingleBodyFilter(except.GetID()) : new J.BodyFilter();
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
