import type { Nullable } from "@crystal/core";
import type { Vec3 } from "../types.ts";

export interface CharacterOptions {
  id: number;
  position: Vec3;
  yaw?: number;
  height?: number;
  radius?: number;
  speed?: number;
  acceleration?: number;
  airAcceleration?: number;
  jumpSpeed?: number;
  stepHeight?: number;
  floorSnap?: number;
  maxSlope?: number;
  turnRate?: number;
  mass?: number;
  strength?: number;
}

export interface WalkCommand {
  type: "walk";
  id: number;
  x: number;
  z: number;
  pace?: number;
  yaw?: number;
  jump?: boolean;
}

export interface CharacterState {
  id: number;
  grounded: boolean;
  steep: boolean;
  ground: Nullable<number>;
  groundNormal: Vec3;
  velocity: Vec3;
  yaw: number;
}

export const defaults = {
  yaw: 0,
  height: 1.8,
  radius: 0.35,
  speed: 5,
  acceleration: 36,
  airAcceleration: 9,
  jumpSpeed: 5.5,
  stepHeight: 0.35,
  floorSnap: 0.4,
  maxSlope: 0.8,
  turnRate: 12,
  mass: 75,
  strength: 100,
} as const;

function range(n: number, min: number, max: number) {
  if (!Number.isFinite(n) || n < min || n > max)
    throw RangeError(`Character value must be in ${min} to ${max}`);
}

export function validateWalk(command: WalkCommand) {
  range(command.x, -1, 1);
  range(command.z, -1, 1);
  range(command.pace ?? 1, 0, 4);
  if (command.yaw !== undefined) range(command.yaw, -1e6, 1e6);
  if (command.jump !== undefined && typeof command.jump !== "boolean")
    throw TypeError("Expected a jump flag");
}

export function validateCharacters(
  items: readonly CharacterOptions[],
  ids: Set<number>,
  gravity?: Vec3,
) {
  if (!Array.isArray(items) || items.length > 64) throw RangeError("Expected up to 64 characters");
  if (items.length && gravity && (gravity[0] !== 0 || gravity[2] !== 0 || gravity[1] >= 0))
    throw RangeError("Characters require downward gravity");
  for (const item of items) {
    const c = { ...defaults, ...item };
    if (!Number.isInteger(c.id) || c.id < 0 || c.id > 0xffffffff || ids.has(c.id))
      throw RangeError("Expected a unique character id");
    ids.add(c.id);
    range(c.yaw, -1e6, 1e6);
    range(c.radius, 0.08, 4);
    range(c.height, c.radius * 2 + 0.01, 16);
    range(c.speed, 0.01, 30);
    range(c.acceleration, 0.01, 500);
    range(c.airAcceleration, 0, 500);
    range(c.jumpSpeed, 0, 30);
    range(c.stepHeight, 0, 2);
    range(c.floorSnap, 0, 2);
    range(c.maxSlope, 0, 1.56);
    range(c.turnRate, 0.1, 100);
    range(c.mass, 1, 1000);
    range(c.strength, 0, 1e5);
  }
}
