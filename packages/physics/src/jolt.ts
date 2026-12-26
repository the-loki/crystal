import type Jolt from "jolt-physics";
import { initialMemoryBytes } from "./memory.ts";
import { terrain } from "./triangles.ts";
import type { BodyOptions, BodyVelocity, Contact, PhysicsSnapshot, Shape } from "./types.ts";
import { maxBodies } from "./validate.ts";
import type { Character } from "./walk.ts";

function modulePath(threads: number, moduleUrl?: string) {
  if (moduleUrl) return new URL(moduleUrl, import.meta.url).href;
  if (import.meta.url.startsWith("file:")) return "jolt-physics/wasm-compat";
  const file = threads
    ? "./jolt-physics.multithread.wasm-compat.js"
    : "./jolt-physics.wasm-compat.js";
  return new URL(file, import.meta.url).href;
}

export async function loadJolt(threads: number, moduleUrl?: string, signal?: AbortSignal) {
  const specifier = modulePath(threads, moduleUrl);
  const { default: init }: typeof import("jolt-physics") = await import(specifier);
  signal?.throwIfAborted();
  const J = await init();
  signal?.throwIfAborted();
  if (J.HEAPU8.byteLength !== initialMemoryBytes) throw Error("Unsupported Jolt heap size");
  const shared =
    typeof SharedArrayBuffer !== "undefined" && J.HEAPU8.buffer instanceof SharedArrayBuffer;
  if (shared !== Boolean(threads))
    throw new Error("Jolt module does not match requested threading mode");
  return J;
}

export function createEngine(J: typeof Jolt, threads: number) {
  const settings = new J.JoltSettings();
  const pairs = new J.ObjectLayerPairFilterTable(1);
  const broad = new J.BroadPhaseLayerInterfaceTable(1, 1);
  const layer = new J.BroadPhaseLayer(0);
  pairs.EnableCollision(0, 0);
  broad.MapObjectToBroadPhaseLayer(0, layer);
  J.destroy(layer);
  settings.mBroadPhaseLayerInterface = broad;
  settings.mObjectLayerPairFilter = pairs;
  settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(
    broad,
    1,
    pairs,
    1,
  );
  settings.mMaxBodies = maxBodies;
  settings.mMaxWorkerThreads = threads;
  const engine = new J.JoltInterface(settings);
  J.destroy(settings);
  return engine;
}

function createShape(J: typeof Jolt, shape: Shape) {
  if (shape.type === "mesh") return terrain(J, shape);
  if (shape.type === "sphere") return new J.SphereShape(shape.radius);
  if (shape.type === "capsule") return new J.CapsuleShape(shape.halfHeight, shape.radius);
  const half = new J.Vec3(...shape.halfExtents);
  const box = new J.BoxShape(half, Math.min(0.05, ...shape.halfExtents));
  J.destroy(half);
  return box;
}

function configureBody(J: typeof Jolt, settings: Jolt.BodyCreationSettings, def: BodyOptions) {
  settings.mUserData = def.id;
  if (def.sensor) settings.mIsSensor = true;
  if (def.plane2D) settings.mAllowedDOFs = J.EAllowedDOFs_Plane2D;
  if (def.friction !== undefined) settings.mFriction = def.friction;
  if (def.restitution !== undefined) settings.mRestitution = def.restitution;
  if (def.continuous) settings.mMotionQuality = J.EMotionQuality_LinearCast;
  if (def.velocity) settings.mLinearVelocity.Set(...def.velocity);
  if (def.angularVelocity) settings.mAngularVelocity.Set(...def.angularVelocity);
  if (def.mass !== undefined) {
    const properties = new J.MassProperties();
    properties.mMass = def.mass;
    settings.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
    settings.mMassPropertiesOverride = properties;
    J.destroy(properties);
  }
}

export function addBody(J: typeof Jolt, api: Jolt.BodyInterface, def: BodyOptions, centerDrop = 0) {
  let shape: Jolt.Shape = createShape(J, def.shape);
  if (centerDrop) {
    const offset = new J.Vec3(0, -centerDrop, 0);
    shape = new J.OffsetCenterOfMassShape(shape, offset);
    J.destroy(offset);
  }
  const position = new J.RVec3(...def.position);
  const rotation = def.rotation ? new J.Quat(...def.rotation) : new J.Quat(0, 0, 0, 1);
  const motion = {
    dynamic: J.EMotionType_Dynamic,
    static: J.EMotionType_Static,
    kinematic: J.EMotionType_Kinematic,
  }[def.motion];
  const settings = new J.BodyCreationSettings(shape, position, rotation, motion, 0);
  if (def.shape.type === "mesh") shape.Release();
  J.destroy(position);
  J.destroy(rotation);
  configureBody(J, settings, def);
  const body = api.CreateBody(settings);
  J.destroy(settings);
  if (!J.getPointer(body)) throw new Error("Jolt body capacity exceeded");
  api.AddBody(body.GetID(), body.IsStatic() ? J.EActivation_DontActivate : J.EActivation_Activate);
  return body;
}

export function readVelocity(id: number, body: Jolt.Body): BodyVelocity {
  const v = body.GetLinearVelocity();
  const velocity = [v.GetX(), v.GetY(), v.GetZ()] as const;
  const w = body.GetAngularVelocity();
  return { id, velocity, angularVelocity: [w.GetX(), w.GetY(), w.GetZ()] };
}

export function snapshot(
  bodies: ReadonlyMap<number, Jolt.Body>,
  actors: ReadonlyMap<number, Character>,
  tick: number,
  contacts: Contact[],
): PhysicsSnapshot {
  const ids = new Uint32Array(bodies.size);
  const transforms = new Float32Array(ids.length * 7);
  let i = 0;
  for (const [id, body] of bodies) {
    const source = actors.get(id)?.actor ?? body;
    const p = source.GetPosition();
    const q = source.GetRotation();
    const offset = i * 7;
    ids[i++] = id;
    transforms[offset] = p.GetX();
    transforms[offset + 1] = p.GetY();
    transforms[offset + 2] = p.GetZ();
    transforms[offset + 3] = q.GetX();
    transforms[offset + 4] = q.GetY();
    transforms[offset + 5] = q.GetZ();
    transforms[offset + 6] = q.GetW();
  }
  return { tick, ids, transforms, contacts };
}
