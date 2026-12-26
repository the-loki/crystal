import type { Optional } from "@crystal/core";
import type Jolt from "jolt-physics";
import { applyCommands } from "./commands.ts";
import { pollContacts, watch } from "./contacts.ts";
import { type Vehicle, vehicle } from "./drive.ts";
import { addBody, createEngine, loadJolt, snapshot } from "./jolt.ts";
import { bodyBytes, type PhysicsBudget, reservePhysics } from "./memory.ts";
import { castRay, casts } from "./ray.ts";
import { removeBody, updateStatics } from "./statics.ts";
import type {
  Contact,
  PhysicsCommand,
  PhysicsOptions,
  PhysicsWorld,
  StaticChanges,
} from "./types.ts";
import { validateCount, validateOptions } from "./validate.ts";
import { defaults } from "./vehicle.ts";

async function start(options: PhysicsOptions, threads: number, signal?: AbortSignal) {
  const J = await loadJolt(threads, options.moduleUrl, signal);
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
    vehicles: new Map<number, Vehicle>(),
    statics: new Map<number, Jolt.Body>(),
    tick: 0,
    timeStep: options.timeStep ?? 1 / 60,
  };
  try {
    if (options.gravity) {
      const gravity = new J.Vec3(...options.gravity);
      system.SetGravity(gravity);
      J.destroy(gravity);
    }
    const vehicles = new Map(options.vehicles?.map((item) => [item.id, item]));
    for (const def of options.bodies) {
      const config = vehicles.get(def.id);
      const drop = config ? (config.centerDrop ?? defaults.centerDrop) : 0;
      const body = addBody(J, api, def, drop);
      bodies.set(def.id, body);
      if (config) state.vehicles.set(def.id, vehicle(J, system, body, config));
    }
    system.OptimizeBroadPhase();
    return { ...state, watched: watch(bodies, options.watchContacts) };
  } catch (error) {
    stop(state);
    throw error;
  }
}

export type State = Awaited<ReturnType<typeof start>>;

function stop({
  J,
  api,
  bodies,
  statics,
  vehicles,
  engine,
}: Pick<State, "J" | "api" | "bodies" | "statics" | "vehicles" | "engine">) {
  for (const vehicle of vehicles.values()) vehicle.destroy();
  for (const group of [bodies, statics]) for (const body of group.values()) removeBody(api, body);
  J.destroy(engine);
}

export async function createWorld(
  options: PhysicsOptions,
  threads: number,
  transferred = false,
): Promise<PhysicsWorld> {
  const { memory, signal, ...scene } = options;
  signal?.throwIfAborted();
  validateOptions(scene);
  const budget = reservePhysics(scene, threads, memory);
  try {
    const staging = budget.staging(scene.bodies);
    try {
      const state = await start(transferred ? scene : structuredClone(scene), threads, signal);
      return handle(state, threads, budget, signal);
    } finally {
      staging?.release();
    }
  } catch (error) {
    budget.release();
    throw error;
  }
}

function handle(
  state: Optional<State>,
  threads: number,
  budget: PhysicsBudget,
  signal?: AbortSignal,
): PhysicsWorld {
  function dispose() {
    if (!state) return;
    signal?.removeEventListener("abort", dispose);
    const previous = state;
    state = undefined;
    try {
      stop(previous);
    } finally {
      budget.release();
    }
  }
  if (signal?.aborted) {
    dispose();
    signal.throwIfAborted();
  }
  signal?.addEventListener("abort", dispose, { once: true });

  function current() {
    if (!state) throw new Error("Physics world has been disposed");
    return state;
  }
  return {
    updateStatics(changes) {
      commitStatics(current(), changes, budget);
    },
    step(count = 1, commands = []) {
      const world = current();
      validateCount(count);
      const lease = budget.snapshot();
      try {
        return advance(world, count, commands);
      } finally {
        lease?.release();
      }
    },
    dispose,
    raycast(origin, direction, options) {
      return castRay(current(), origin, direction, options);
    },
    raycasts(rays) {
      return casts(current(), rays);
    },
    inspect() {
      return inspect(current(), threads, budget);
    },
  };
}

function commitStatics(world: State, changes: StaticChanges, budget: PhysicsBudget) {
  const finish = budget.statics(changes);
  try {
    updateStatics(world, changes);
    finish?.(true);
  } catch (error) {
    finish?.(false);
    throw error;
  }
}

function advance(world: State, count: number, commands: readonly PhysicsCommand[]) {
  const finish = applyCommands(world, commands, count);
  const contacts: Contact[] = [];
  for (let i = 0; i < count; i++) {
    for (const car of world.vehicles.values()) car.step(world.timeStep);
    world.engine.Step(world.timeStep, 1);
    world.tick++;
    pollContacts(world, contacts);
  }
  finish?.();
  const result = snapshot(world.bodies, world.tick, contacts);
  if (world.vehicles.size)
    result.vehicles = Array.from(world.vehicles.values(), (car) => car.read());
  return result;
}

function inspect(
  { J, system, tick, timeStep, statics, vehicles }: State,
  threads: number,
  budget: PhysicsBudget,
) {
  return {
    ...budget.info,
    estimatedJsBytes: budget.info.estimatedJsBytes + statics.size * bodyBytes,
    streamedBodies: statics.size,
    tick,
    timeStep,
    threads,
    bodyCount: system.GetNumBodies(),
    vehicleCount: vehicles.size,
    activeBodies: system.GetNumActiveBodies(J.EBodyType_RigidBody),
    memoryBytes: J.HEAPU8.byteLength,
    freeBytes: J.JoltInterface.prototype.sGetFreeMemory(),
  };
}
