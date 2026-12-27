import { inputCommand, inspectComponent, schema as s } from "@crystal/agent";
import type { World } from "@crystal/core";
import type { WalkCommand } from "../character/config.ts";
import type { DriveCommand } from "../vehicle/config.ts";
import { driver, walker } from "./controls.ts";
import { vehicleState } from "./interpolate.ts";
import { characterState } from "./system.ts";

const id = s.integer({ minimum: 1, maximum: 0xffffffff }),
  axis = s.number({ minimum: -1, maximum: 1 }),
  pedal = s.number({ minimum: 0, maximum: 1 });

export function controlOperations(host: { world: World; send(input: DriveCommand): unknown }) {
  return [
    inspectComponent(host.world, vehicleState, {
      id: "physics.vehicle",
      summary: "Read wheel contacts and local poses, chassis velocity, speed, RPM and gear",
      project: ({ id, grounded, velocity, speed, rpm, gear, steer, wheels }) => ({
        id,
        grounded,
        velocity,
        speed,
        rpm,
        gear,
        steer,
        wheels,
      }),
    }),
    inputCommand(host, {
      id: "physics.drive",
      summary: "Queue a normalized steering and pedal state on a controllable car",
      input: s.object({
        id,
        throttle: axis,
        steer: axis,
        brake: s.optional(pedal),
        handbrake: s.optional(pedal),
      }),
      command(values) {
        if (!host.world.has(values.id, driver)) throw Error("No driver");
        return { type: "drive", ...values };
      },
    }),
  ];
}

export function characterOperations(host: { world: World; send(input: WalkCommand): unknown }) {
  return [
    inspectComponent(host.world, characterState, {
      id: "physics.character",
      summary: "Read character yaw, actual velocity, floor normal and support",
      project: ({ id, yaw, velocity, grounded, ground, groundNormal, steep }) => ({
        id,
        yaw,
        velocity,
        grounded,
        ground,
        groundNormal,
        steep,
      }),
    }),
    inputCommand(host, {
      id: "physics.walk",
      summary: "Queue world-space movement, facing and a jump pulse on a controllable character",
      input: s.object({
        id,
        x: axis,
        z: axis,
        yaw: s.optional(s.number({ minimum: -1e6, maximum: 1e6 })),
        pace: s.optional(s.number({ minimum: 0, maximum: 4 })),
        jump: s.optional(s.boolean()),
      }),
      command(values) {
        if (!host.world.has(values.id, walker)) throw Error("No walker");
        return { type: "walk", ...values };
      },
    }),
  ];
}
