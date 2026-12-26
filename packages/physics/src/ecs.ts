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
  let expected = 0,
    offset = 0;
  const installed = new Map<number, StaticCollider>();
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
          const snapshot = await solver.step(1, commands);
          expected = tick + 1;
          if (snapshot.tick + offset !== tick)
            throw Error(`Received physics tick ${snapshot.tick}, expected ${tick - offset}`);
          writePoses(world, snapshot);
          for (const contact of snapshot.contacts)
            events.emit(collision, offset ? { ...contact, tick: contact.tick + offset } : contact);
        },
      },
    ],
    dispose() {
      installed.clear();
      return solver.dispose();
    },
  };
}
