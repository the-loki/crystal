import { inputCommand, inspectComponent, schema as s } from "@crystal/agent";
import type { World } from "@crystal/core";
import { driver } from "./controls.ts";
import { vehicleState } from "./ecs.ts";
import type { DriveCommand } from "./vehicle.ts";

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
