import type { Optional } from "@crystal/core";
import type Jolt from "jolt-physics";
import { type Character, character } from "../character/walk.ts";
import { createEngine, loadJolt } from "../jolt.ts";
import type {
  Contact,
  PhysicsCommand,
  PhysicsOptions,
  PhysicsWorld,
  StaticChanges,
} from "../types.ts";
import { defaults } from "../vehicle/config.ts";
import { type Vehicle, vehicle } from "../vehicle/drive.ts";
import { addBody, readVelocity, snapshot } from "./bodies.ts";
import { applyCommands } from "./commands.ts";
import { pollContacts, watch } from "./contacts.ts";
import { bodyBytes, type PhysicsBudget, reservePhysics } from "./memory.ts";
import { castRay, casts } from "./ray.ts";
import { removeBody, updateStatics } from "./statics.ts";
import { validateCount, validateOptions } from "./validate.ts";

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
    reports: new Map<number, Jolt.Body>(),
    vehicles: new Map<number, Vehicle>(),
    actors: new Map<number, Character>(),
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
      if (def.reportVelocity) state.reports.set(def.id, body);
      if (config) state.vehicles.set(def.id, vehicle(J, system, body, config));
    }
    for (const config of options.characters ?? []) {
      const actor = character(J, engine, config);
      state.actors.set(config.id, actor);
      bodies.set(config.id, actor.body);
    }
    system.OptimizeBroadPhase();
    for (const actor of state.actors.values()) actor.refresh();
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
  actors,
  engine,
}: Pick<State, "J" | "api" | "bodies" | "statics" | "vehicles" | "actors" | "engine">) {
  for (const vehicle of vehicles.values()) vehicle.destroy();
  for (const [id, actor] of actors) {
    bodies.delete(id);
    actor.destroy();
  }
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
    for (const actor of world.actors.values()) actor.refresh();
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
    for (const actor of world.actors.values()) actor.step(world.timeStep);
    world.engine.Step(world.timeStep, 1);
    world.tick++;
    pollContacts(world, contacts);
  }
  finish?.();
  const result = snapshot(world.bodies, world.actors, world.tick, contacts);
  if (world.reports.size)
    result.velocities = Array.from(world.reports, ([id, body]) => readVelocity(id, body));
  if (world.actors.size)
    result.characters = Array.from(world.actors.values(), (actor) => actor.read());
  if (world.vehicles.size)
    result.vehicles = Array.from(world.vehicles.values(), (car) => car.read());
  return result;
}

function inspect(
  { J, system, tick, timeStep, statics, vehicles, actors }: State,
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
    characterCount: actors.size,
    vehicleCount: vehicles.size,
    activeBodies: system.GetNumActiveBodies(J.EBodyType_RigidBody),
    memoryBytes: J.HEAPU8.byteLength,
    freeBytes: J.JoltInterface.prototype.sGetFreeMemory(),
  };
}
