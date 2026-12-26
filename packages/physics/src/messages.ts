import type { PhysicsCommand, PhysicsWorkerOptions, StaticChanges, Vec3 } from "./types.ts";

export type Request =
  | { type: "open"; options: Omit<PhysicsWorkerOptions, "memory" | "signal"> }
  | { type: "statics"; changes: StaticChanges }
  | { type: "step"; count: number; commands: readonly PhysicsCommand[] }
  | { type: "raycast"; origin: Vec3; direction: Vec3 }
  | { type: "inspect" }
  | { type: "dispose" };

export interface Message {
  id: number;
  request: Request;
}

export type Reply<T> = { id: number; result: T } | { id: number; error: string };
