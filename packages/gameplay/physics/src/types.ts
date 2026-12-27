import type { Nullable } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import type { CharacterOptions, CharacterState, WalkCommand } from "./character/config.ts";
import type { DriveCommand, VehicleOptions, VehicleState } from "./vehicle/config.ts";

export type Vec3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];

export interface MeshShape {
  readonly type: "mesh";
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

export type Shape =
  | MeshShape
  | { type: "box"; halfExtents: Vec3 }
  | { type: "capsule"; halfHeight: number; radius: number }
  | { type: "sphere"; radius: number };

export interface BodyOptions {
  id: number;
  motion: "static" | "dynamic" | "kinematic";
  shape: Shape;
  position: Vec3;
  rotation?: Quat;
  velocity?: Vec3;
  angularVelocity?: Vec3;
  continuous?: boolean;
  reportVelocity?: boolean;
  mass?: number;
  restitution?: number;
  friction?: number;
  plane2D?: boolean;
  sensor?: boolean;
}

export interface StaticCollider {
  readonly position: Vec3;
  readonly shape: Readonly<Shape>;
  readonly rotation?: Quat;
  readonly friction?: number;
  readonly restitution?: number;
}

export type StaticBody = StaticCollider & { readonly id: number };

export interface StaticChanges {
  add?: readonly StaticBody[];
  remove?: readonly number[];
}

export interface PhysicsOptions {
  memory?: Memory;
  signal?: AbortSignal;
  moduleUrl?: string;
  bodies: readonly BodyOptions[];
  characters?: readonly CharacterOptions[];
  vehicles?: readonly VehicleOptions[];
  gravity?: Vec3;
  timeStep?: number;
  watchContacts?: readonly (readonly [number, number])[];
}

export interface BodyVelocity {
  id: number;
  velocity: Vec3;
  angularVelocity: Vec3;
}

export interface PhysicsSnapshot {
  velocities?: BodyVelocity[];
  tick: number;
  contacts: Contact[];
  characters?: CharacterState[];
  vehicles?: VehicleState[];
  ids: Uint32Array<ArrayBuffer>;
  transforms: Float32Array<ArrayBuffer>;
}

export interface PhysicsWorld {
  updateStatics(changes: StaticChanges): void;
  step(count?: number, commands?: readonly PhysicsCommand[]): PhysicsSnapshot;
  raycast(origin: Vec3, direction: Vec3, options?: RayOptions): Nullable<RayHit>;
  raycasts(rays: readonly Ray[]): Nullable<RayHit>[];
  inspect(): PhysicsInfo;
  dispose(): void;
}

export type PhysicsCommand =
  | { type: "impulse"; id: number; impulse: Vec3; point?: Vec3 }
  | { type: "velocity"; id: number; velocity: Vec3; angularVelocity?: Vec3 }
  | { type: "move"; id: number; position: Vec3; rotation?: Quat }
  | { type: "teleport"; id: number; position: Vec3; rotation?: Quat; preserveSpeed?: boolean }
  | DriveCommand
  | WalkCommand;

export interface RayOptions {
  exclude?: number;
  backFaces?: boolean;
}
export interface Ray extends RayOptions {
  origin: Vec3;
  direction: Vec3;
}

export interface RayHit {
  id: number;
  fraction: number;
  position: Vec3;
  normal: Vec3;
}

export interface Contact {
  tick: number;
  type: "begin" | "end";
  a: number;
  b: number;
}

export interface PhysicsInfo {
  tick: number;
  bodyCount: number;
  characterCount: number;
  vehicleCount: number;
  streamedBodies: number;
  activeBodies: number;
  timeStep: number;
  threads: number;
  initialMemoryBytes: number;
  estimatedJsBytes: number;
  snapshotBytes: number;
  memoryBytes: number;
  freeBytes: number;
}

export interface PhysicsWorkerOptions extends PhysicsOptions {
  timeoutMs?: number;
  threads?: number;
}

export type PhysicsWorker = {
  [K in keyof PhysicsWorld]: (
    ...args: Parameters<PhysicsWorld[K]>
  ) => Promise<ReturnType<PhysicsWorld[K]>>;
};
