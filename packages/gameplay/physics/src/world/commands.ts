import type Jolt from "jolt-physics";
import { validateWalk } from "../character/config.ts";
import type { PhysicsCommand } from "../types.ts";
import { validateDrive } from "../vehicle/config.ts";
import type { State } from "./index.ts";
import { validateRotation, vector } from "./validate.ts";

function check(world: State, command: PhysicsCommand, count: number) {
  const body = world.bodies.get(command.id);
  if (!body) throw new RangeError(`Unknown body ${command.id}`);
  const actor = world.actors.has(command.id);
  if (actor && command.type !== "walk" && command.type !== "teleport")
    throw Error("A character accepts walk and teleport");
  switch (command.type) {
    case "walk":
      if (!actor) throw Error("Walk requires a character");
      validateWalk(command);
      break;
    case "drive":
      if (!world.vehicles.has(command.id)) throw Error("Drive requires a vehicle");
      validateDrive(command);
      break;
    case "impulse":
      if (!body.IsDynamic()) throw new Error("An impulse requires a dynamic body");
      vector(command.impulse, "impulse");
      if (command.point !== undefined) vector(command.point, "point");
      break;
    case "velocity":
      if (body.IsStatic()) throw new Error("A static body cannot have velocity");
      vector(command.velocity, "velocity");
      if (command.angularVelocity !== undefined) vector(command.angularVelocity, "angularVelocity");
      break;
    case "move":
    case "teleport":
      if (command.type === "move" && (!body.IsKinematic() || !count)) {
        throw new Error("Moving requires a kinematic body and a positive step count");
      }
      if (command.type === "teleport" && command.preserveSpeed && !world.vehicles.has(command.id))
        throw Error("Only vehicles can preserve speed");
      vector(command.position, "position");
      if (command.rotation !== undefined) {
        validateRotation(command.rotation);
        if (actor && (Math.abs(command.rotation[0]) > 1e-6 || Math.abs(command.rotation[2]) > 1e-6))
          throw Error("Character rotation requires yaw only");
      }
      break;
    default:
      throw new TypeError("Unknown physics command");
  }
  return body;
}

function halt({ J, api }: State, body: Jolt.Body) {
  const zero = J.Vec3.prototype.sZero();
  api.SetLinearAndAngularVelocity(body.GetID(), zero, zero);
}

function execute(world: State, body: Jolt.Body, command: PhysicsCommand, duration: number) {
  const { J, api } = world;
  const id = body.GetID();
  if (command.type === "walk") return world.actors.get(command.id)?.walk(command);
  const actor = world.actors.get(command.id);
  if (actor && command.type === "teleport")
    return actor.teleport(command.position, command.rotation);
  if (command.type === "drive") return world.vehicles.get(command.id)?.drive(command);
  if (command.type === "velocity" || command.type === "impulse") {
    const value = new J.Vec3(...(command.type === "velocity" ? command.velocity : command.impulse));
    if (command.type === "velocity") {
      if (command.angularVelocity) {
        const spin = new J.Vec3(...command.angularVelocity);
        api.SetLinearAndAngularVelocity(id, value, spin);
        J.destroy(spin);
      } else api.SetLinearVelocity(id, value);
    } else if (command.point) {
      const point = new J.RVec3(...command.point);
      api.AddImpulse(id, value, point);
      J.destroy(point);
    } else api.AddImpulse(id, value);
    J.destroy(value);
    return;
  }
  const position = new J.RVec3(...command.position);
  const rotation = command.rotation ? new J.Quat(...command.rotation) : body.GetRotation();
  if (command.type === "move") {
    api.MoveKinematic(id, position, rotation, duration);
  } else {
    const car = world.vehicles.get(command.id);
    const speed = command.preserveSpeed ? car?.speed() : 0;
    api.SetPositionAndRotation(
      id,
      position,
      rotation,
      body.IsStatic() ? J.EActivation_DontActivate : J.EActivation_Activate,
    );
    if (!body.IsStatic()) halt(world, body);
    car?.reset(speed ?? 0);
  }
  J.destroy(position);
  if (command.rotation) J.destroy(rotation);
}

export function applyCommands(world: State, commands: readonly PhysicsCommand[], count: number) {
  if (commands.length === 0) return;
  const targets = Array.from(commands, (command) => check(world, command, count));
  const moving = new Set<Jolt.Body>();
  for (const [index, command] of commands.entries()) {
    const body = targets[index];
    if (command.type === "move") moving.add(body);
    else if (moving.delete(body)) halt(world, body);
    execute(world, body, command, count * world.timeStep);
  }
  return () => {
    for (const body of moving) halt(world, body);
  };
}
