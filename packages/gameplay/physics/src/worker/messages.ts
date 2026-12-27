import type { PhysicsCommand, PhysicsWorkerOptions, Ray, StaticChanges } from "../types.ts";

export type Request =
  | { type: "open"; options: Omit<PhysicsWorkerOptions, "memory" | "signal"> }
  | { type: "statics"; changes: StaticChanges }
  | { type: "step"; count: number; commands: readonly PhysicsCommand[] }
  | { type: "raycast"; ray: Ray }
  | { type: "rays"; rays: readonly Ray[] }
  | { type: "inspect" }
  | { type: "dispose" };

export interface Message {
  id: number;
  request: Request;
}

export type Reply<T> = { id: number; result: T } | { id: number; error: string };
