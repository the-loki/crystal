import { component, event, type Plugin, type World } from "@crystal/core";
import type {
  Contact,
  PhysicsCommand,
  PhysicsSnapshot,
  PhysicsWorker,
  PhysicsWorld,
  Quat,
  StaticCollider,
  Vec3,
} from "./types.ts";

export const staticBody = component<StaticCollider>("physics.staticBody");
export const pose = component<{ position: Vec3; rotation: Quat }>("physics.pose");
export const force = event<PhysicsCommand>("physics.command");
export const collision = event<Contact>("physics.contact");

function writePoses(world: World, { ids, transforms }: PhysicsSnapshot) {
  for (let i = 0; i < ids.length; i++) {
    const body = world.get(ids[i], pose);
    if (!body) continue;
    const j = i * 7;
    body.position = [transforms[j], transforms[j + 1], transforms[j + 2]];
    body.rotation = [transforms[j + 3], transforms[j + 4], transforms[j + 5], transforms[j + 6]];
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

export function physicsSystem<Input>(solver: PhysicsWorld | PhysicsWorker): Plugin<Input> {
  let initialized = false;
  const installed = new Map<number, StaticCollider>();
  return {
    name: "physics",
    systems: [
      {
        phase: "physics",
        async run({ tick, world, events, dt }) {
          if (!initialized) {
            const info = await solver.inspect();
            if (Math.abs(info.timeStep - dt) > 1e-8 || info.tick !== tick - 1)
              throw Error("Physics clock does not match the game");
            initialized = true;
          }
          await syncStatics(world, solver, installed);
          const commands = events.read(force).map((entry) => entry.value);
          const snapshot = await solver.step(1, commands);
          if (snapshot.tick !== tick)
            throw Error(`Received physics tick ${snapshot.tick}, expected ${tick}`);
          writePoses(world, snapshot);
          for (const contact of snapshot.contacts) events.emit(collision, contact);
        },
      },
    ],
    dispose() {
      installed.clear();
      return solver.dispose();
    },
  };
}
