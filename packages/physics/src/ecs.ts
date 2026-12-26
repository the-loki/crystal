import {
  type Component,
  component,
  event,
  type Optional,
  type Plugin,
  type World,
} from "@crystal/core";
import type { CharacterState } from "./character.ts";
import { pose, previousPose, previousWheels, vehicleState } from "./interpolate.ts";
import type {
  BodyVelocity,
  Contact,
  PhysicsCommand,
  PhysicsSnapshot,
  PhysicsWorker,
  PhysicsWorld,
  StaticCollider,
} from "./types.ts";

export const bodyVelocity = component<BodyVelocity>("physics.velocity");
export const characterState = component<CharacterState>("physics.character");
export const staticBody = component<StaticCollider>("physics.staticBody");
export { pose, vehicleState };
export const force = event<PhysicsCommand>("physics.command");
export const collision = event<Contact>("physics.contact");

function writePoses(
  world: World,
  { ids, transforms, vehicles }: PhysicsSnapshot,
  dt: number,
  commands: readonly PhysicsCommand[],
) {
  let cuts: Optional<Set<number>>;
  for (const c of commands)
    if (c.type === "teleport") {
      cuts ??= new Set();
      cuts.add(c.id);
    }
  if (vehicles)
    for (const { id } of vehicles) {
      if (!world.has(id, previousWheels)) continue;
      const last = world.get(id, vehicleState);
      const keep = last && world.has(id, pose) && !cuts?.has(id);
      world.set(id, previousWheels, keep ? { wheels: last.wheels, dt } : null);
    }
  for (let i = 0; i < ids.length; i++) {
    const body = world.get(ids[i], pose);
    if (!body) continue;
    const history = world.has(ids[i], previousPose);
    if (history && !cuts?.has(ids[i])) world.set(ids[i], previousPose, { ...body });
    const j = i * 7;
    body.position = [transforms[j], transforms[j + 1], transforms[j + 2]];
    body.rotation = [transforms[j + 3], transforms[j + 4], transforms[j + 5], transforms[j + 6]];
    if (history && cuts?.has(ids[i])) world.set(ids[i], previousPose, { ...body });
  }
}

async function syncStatics(
  world: World,
  solver: PhysicsWorld | PhysicsWorker,
  installed: Map<number, StaticCollider>,
) {
  const add: [number, StaticCollider][] = [];
  const remove: number[] = [];
  world.query(staticBody).each((id, value) => {
    if (installed.get(id) !== value) add.push([id, value]);
  });
  for (const [id, value] of installed) {
    if (world.get(id, staticBody) !== value) remove.push(id);
  }
  if (!add.length && !remove.length) return;
  await solver.updateStatics({ add: add.map(([id, value]) => ({ ...value, id })), remove });
  for (const id of remove) installed.delete(id);
  for (const [id, value] of add) installed.set(id, value);
}

function link<T extends { id: number }>(world: World, key: Component<T>, states: T[]) {
  for (const state of states) {
    if (world.has(state.id, pose)) world.set(state.id, key, state);
    else if (world.has(state.id, key)) world.remove(state.id, key);
  }
}

type Controls = Map<number, "drive" | "walk">;

function input(commands: PhysicsCommand[], held?: Controls) {
  let next: Optional<Controls>;
  for (const c of commands) {
    if (c.type !== "drive" && c.type !== "walk") continue;
    next ??= new Map();
    next.set(c.id, c.type);
  }
  if (held)
    for (const [id, type] of held) {
      if (next?.has(id)) continue;
      commands.push(
        type === "drive" ? { type, id, throttle: 0, steer: 0 } : { type, id, x: 0, z: 0 },
      );
    }
  return next;
}

export function physicsSystem<Input>(solver: PhysicsWorld | PhysicsWorker): Plugin<Input> {
  let expected = 0,
    offset = 0;
  const installed = new Map<number, StaticCollider>();
  let active: Optional<World>;
  let held: Optional<Controls>;

  return {
    name: "physics",
    systems: [
      {
        phase: "physics",
        async run({ tick, world, events, dt }) {
          if (!expected) {
            const info = await solver.inspect();
            if (Math.abs(info.timeStep - dt) > 1e-8 || (info.tick !== 0 && info.tick !== tick - 1))
              throw Error("Physics clock does not match the game");
            // A newly loaded level starts its local solver at zero.
            offset = tick - 1 - info.tick;
            expected = tick;
          }
          if (expected !== tick) throw Error(`Physics already advanced past game tick ${tick}`);
          await syncStatics(world, solver, installed);
          const commands = events.read(force).map((entry) => entry.value);
          const next = input(commands, held);
          const snapshot = await solver.step(1, commands);
          held = next;
          expected = tick + 1;
          if (snapshot.tick + offset !== tick)
            throw Error(`Received physics tick ${snapshot.tick}, expected ${tick - offset}`);
          writePoses(world, snapshot, dt, commands);
          if (snapshot.characters || snapshot.vehicles || snapshot.velocities) active = world;
          if (snapshot.velocities) link(world, bodyVelocity, snapshot.velocities);
          if (snapshot.characters) link(world, characterState, snapshot.characters);
          if (snapshot.vehicles) link(world, vehicleState, snapshot.vehicles);
          for (const contact of snapshot.contacts)
            events.emit(collision, offset ? { ...contact, tick: contact.tick + offset } : contact);
        },
      },
    ],
    dispose() {
      installed.clear();
      const world = active;
      world?.query(vehicleState).each((id) => {
        if (world.has(id, previousWheels)) world.set(id, previousWheels, null);
        world.defer(() => world.remove(id, vehicleState));
      });
      world
        ?.query(characterState)
        .each((id) => world.defer(() => world.remove(id, characterState)));
      world?.query(bodyVelocity).each((id) => world.defer(() => world.remove(id, bodyVelocity)));
      active = undefined;
      held = undefined;
      return solver.dispose();
    },
  };
}
