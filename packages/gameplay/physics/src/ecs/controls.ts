import { component, type Optional, type Plugin, type World } from "@crystal/core";
import { validateWalk, type WalkCommand } from "../character/config.ts";
import { type DriveCommand, validateDrive } from "../vehicle/config.ts";
import { force } from "./system.ts";

export type ControlInput = DriveCommand | WalkCommand;
export const driver = component<Omit<DriveCommand, "id" | "type">>("physics.driver");
export const walker = component<Omit<WalkCommand, "id" | "type">>("physics.walker");

function apply(world: World, command: ControlInput) {
  if (command.type === "drive" && world.has(command.id, driver)) {
    validateDrive(command);
    const { id, throttle, steer, brake = 0, handbrake = 0 } = command;
    world.set(id, driver, { throttle, steer, brake, handbrake });
  } else if (command.type === "walk") {
    const previous = world.get(command.id, walker);
    if (!previous) return;
    validateWalk(command);
    const { id, type: _, ...movement } = command;
    if (previous.jump) movement.jump = true;
    world.set(id, walker, movement);
  }
}

export function controlSystem(): Plugin<ControlInput>;
export function controlSystem<Input>(
  select: (input: Input) => Optional<ControlInput>,
): Plugin<Input>;
export function controlSystem<Input>(
  select?: (input: Input) => Optional<ControlInput>,
): Plugin<Input> {
  return {
    name: "physics.controls",
    systems: [
      {
        phase: "input",
        run({ world, events, inputs }) {
          for (const input of inputs) {
            const command = select ? select(input) : (input as ControlInput);
            if (command) apply(world, command);
          }
          world
            .query(driver)
            .each((id, value) => events.emit(force, { ...value, type: "drive", id }));
          world.query(walker).each((id, value) => {
            events.emit(force, { ...value, type: "walk", id });
            if (value.jump) world.set(id, walker, { ...value, jump: false });
          });
        },
      },
    ],
  };
}
