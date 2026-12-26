import { component, type Optional, type Plugin } from "@crystal/core";
import { force } from "./ecs.ts";
import { type DriveCommand, validateDrive } from "./vehicle.ts";

export const driver = component<Omit<DriveCommand, "id" | "type">>("physics.driver");

export function controlSystem(): Plugin<DriveCommand>;
export function controlSystem<Input>(
  select: (input: Input) => Optional<DriveCommand>,
): Plugin<Input>;
export function controlSystem<Input>(
  select?: (input: Input) => Optional<DriveCommand>,
): Plugin<Input> {
  return {
    name: "physics.controls",
    systems: [
      {
        phase: "input",
        run({ world, events, inputs }) {
          for (const input of inputs) {
            const command = select ? select(input) : (input as DriveCommand);
            if (command?.type !== "drive" || !world.has(command.id, driver)) continue;
            validateDrive(command);
            const { id, throttle, steer, brake = 0, handbrake = 0 } = command;
            world.set(id, driver, { throttle, steer, brake, handbrake });
          }
          world
            .query(driver)
            .each((id, value) => events.emit(force, { ...value, type: "drive", id }));
        },
      },
    ],
  };
}
