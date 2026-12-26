import type { Optional } from "@crystal/core";
import type Jolt from "jolt-physics";
import { applyCommands } from "./commands.ts";
import { pollContacts, watch } from "./contacts.ts";
import { addBody, createEngine, loadJolt, snapshot } from "./jolt.ts";
import { castRay } from "./ray.ts";
import type { Contact, PhysicsOptions, PhysicsWorld } from "./types.ts";
import { validateCount, validateOptions } from "./validate.ts";

async function start(options: PhysicsOptions, threads: number) {
  validateOptions(options);
  const J = await loadJolt(threads, options.moduleUrl);
  const engine = createEngine(J, threads);
  const system = engine.GetPhysicsSystem();
  const api = system.GetBodyInterface();
  const bodies = new Map<number, Jolt.Body>();
  const state = {
    J,
    engine,
    system,
    api,
    bodies,
    tick: 0,
    timeStep: options.timeStep ?? 1 / 60,
  };
  try {
    if (options.gravity) {
      const gravity = new J.Vec3(...options.gravity);
      system.SetGravity(gravity);
      J.destroy(gravity);
    }
    for (const def of options.bodies) bodies.set(def.id, addBody(J, api, def));
    system.OptimizeBroadPhase();
    return { ...state, watched: watch(bodies, options.watchContacts) };
  } catch (error) {
    stop(state);
    throw error;
  }
}

export type State = Awaited<ReturnType<typeof start>>;

function stop({ J, api, bodies, engine }: Pick<State, "J" | "api" | "bodies" | "engine">) {
  for (const body of bodies.values()) {
    api.RemoveBody(body.GetID());
    api.DestroyBody(body.GetID());
  }
  J.destroy(engine);
}

export function createPhysics(options: PhysicsOptions) {
  return createWorld(options, 0);
}

export async function createWorld(options: PhysicsOptions, threads: number): Promise<PhysicsWorld> {
  let state: Optional<State> = await start(structuredClone(options), threads);
  function current() {
    if (!state) throw new Error("Physics world has been disposed");
    return state;
  }
  return {
    step(count = 1, commands = []) {
      const world = current();
      validateCount(count);
      const finish = applyCommands(world, commands, count);
      const contacts: Contact[] = [];
      for (let i = 0; i < count; i++) {
        world.engine.Step(world.timeStep, 1);
        world.tick++;
        pollContacts(world, contacts);
      }
      finish?.();
      return snapshot(world.bodies, world.tick, contacts);
    },
    raycast(origin, direction) {
      return castRay(current(), origin, direction);
    },
    inspect() {
      const { J, system, tick, timeStep } = current();
      const memory = J.JoltInterface.prototype;
      return {
        tick,
        timeStep,
        threads,
        bodyCount: system.GetNumBodies(),
        activeBodies: system.GetNumActiveBodies(J.EBodyType_RigidBody),
        memoryBytes: memory.sGetTotalMemory(),
        freeBytes: memory.sGetFreeMemory(),
      };
    },
    dispose() {
      if (!state) return;
      const previous = state;
      state = undefined;
      stop(previous);
    },
  };
}
