import type { BodyOptions, Quat, Vec3 } from "../types.ts";

export interface VehicleOptions {
  id: number;
  wheelBase?: number;
  track?: number;
  radius?: number;
  width?: number;
  anchorY?: number;
  suspension?: readonly [number, number];
  frequency?: number;
  damping?: number;
  steer?: number;
  steerRate?: number;
  steerFade?: number;
  torque?: number;
  brakeTorque?: number;
  handbrakeTorque?: number;
  drive?: "front" | "rear" | "all";
  antiRoll?: number;
  grip?: number;
  centerDrop?: number;
  maxRoll?: number;
  wheelCast?: "ray" | "sphere" | "cylinder";
}

export interface DriveCommand {
  type: "drive";
  id: number;
  throttle: number;
  steer: number;
  brake?: number;
  handbrake?: number;
}

export interface WheelState {
  position: Vec3;
  rotation: Quat;
  steer: number;
  spin: number;
  angularVelocity: number;
  contact: boolean;
  suspension: number;
  slip: number;
}
export interface VehicleState {
  id: number;
  speed: number;
  velocity: Vec3;
  grounded: number;
  steer: number;
  gear: number;
  rpm: number;
  wheels: WheelState[];
}

export const defaults = {
  wheelBase: 2.8,
  track: 1.6,
  radius: 0.35,
  width: 0.24,
  anchorY: -0.2,
  suspension: [0.18, 0.5],
  frequency: 2.2,
  damping: 0.7,
  steer: 0.55,
  steerRate: 2.8,
  steerFade: 10,
  torque: 650,
  brakeTorque: 2200,
  handbrakeTorque: 3800,
  drive: "all",
  antiRoll: 3500,
  grip: 1.55,
  centerDrop: 0.46,
  maxRoll: 0.5,
  wheelCast: "sphere",
} as const;

function range(value: number, lo: number, hi: number) {
  if (!Number.isFinite(value) || value < lo || value > hi)
    throw RangeError(`Vehicle value must be between ${lo} and ${hi}`);
}

export function validateDrive(command: DriveCommand) {
  range(command.throttle, -1, 1);
  range(command.steer, -1, 1);
  range(command.brake ?? 0, 0, 1);
  range(command.handbrake ?? 0, 0, 1);
}

function validate(options: VehicleOptions) {
  const v = { ...defaults, ...options };
  if (
    !["ray", "sphere", "cylinder"].includes(v.wheelCast) ||
    !["front", "rear", "all"].includes(v.drive)
  )
    throw TypeError("Invalid vehicle configuration");
  if (!Array.isArray(v.suspension) || v.suspension.length !== 2)
    throw RangeError("Invalid suspension range");
  range(v.track, 0.1, 20);
  range(v.wheelBase, 0.1, 20);
  range(v.radius, 0.03, 5);
  range(v.width, 0.02, 2 * v.radius);
  range(v.anchorY, -4, 4);
  range(v.suspension[0], 0, 4);
  range(v.suspension[1], v.suspension[0] + 0.01, 5);
  range(v.frequency, 0.1, 12);
  range(v.damping, 0.01, 4);
  range(v.steer, 0.01, 1.45);
  range(v.steerRate, 0.1, 60);
  range(v.steerFade, 1, 200);
  range(v.torque, 1, 5000);
  range(v.brakeTorque, 1, 30000);
  range(v.handbrakeTorque, 0, 30000);
  range(v.antiRoll, 0, 100000);
  range(v.grip, 0.1, 5);
  range(v.centerDrop, 0, 2);
  range(v.maxRoll, 0.02, Math.PI);
}

export function validateVehicles(items: readonly VehicleOptions[], bodies: readonly BodyOptions[]) {
  if (!Array.isArray(items) || items.length > 64) throw RangeError("Expected up to 64 vehicles");
  const ids = new Set<number>();
  for (const v of items) {
    const body = bodies.find((b) => b.id === v.id);
    if (!body || ids.has(v.id) || body.motion !== "dynamic" || body.sensor || body.plane2D)
      throw RangeError("A vehicle requires a unique 3D dynamic chassis");
    ids.add(v.id);
    validate(v);
  }
}
