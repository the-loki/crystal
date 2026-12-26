import { Game } from "@crystal/core";
import { createPhysicsWorker, physicsSystem, pose } from "@crystal/physics";
import { Memory } from "@crystal/resources";
import { withPackedBytes } from "@crystal/streaming";
import { heightmap } from "@crystal/streaming/clipmap";
import { lagoonColliders } from "../../lagoon/index.ts";
import { stationHulls } from "../../stations.ts";
import { survey as mission, type SurveyInput, startSurvey } from "../../survey/index.ts";
import { distance } from "../../survey/route.ts";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { outcrops } from "../../terrain/rocks.ts";
import { survey } from "../../terrain/survey.ts";
import { createFlight, flight, pilot } from "../index.ts";

export async function verify() {
  const game = new Game(),
    memory = new Memory();
  const { world } = game;
  const url = new URL("./basin.bin.gz", document.baseURI);
  const { heightAt } = await withPackedBytes({ ...survey, url }, memory, (bytes) =>
    heightmap({ ...plateau, values: decodeRelief(bytes, side) }),
  );
  const colliders = lagoonColliders().concat({ center: [2048, 512.12, 8480], size: [80, 0.4, 80] });
  const { id, physics, plugin } = createFlight(world, { heightAt, colliders, memory });
  const worker = await createPhysicsWorker("./worker.js", { ...physics, memory });
  const get = () => world.require(id, pose).position;
  const control = world.require(id, pilot),
    state = world.require(id, flight);
  game.use(physicsSystem(worker)).use(plugin);
  const costs: number[] = [];
  let top = 0,
    min = Infinity;
  async function cruise(steps: number) {
    Object.assign(control, { throttle: 1, hover: false, boost: true });
    for (let i = 0; i < steps; i++) {
      const start = performance.now();
      await game.step();
      costs.push(performance.now() - start);
      top = Math.max(top, state.speed);
      min = Math.min(min, state.clearance);
      if (state.crashed || state.clearance < 0.87) throw Error("Aircraft penetrated the basin");
    }
  }
  async function run() {
    await game.step(10);
    if (!state.grounded) throw Error("Aircraft left its stand before takeoff");
    await cruise(1100);
    if (get()[2] > 3350 || top < 304)
      throw Error("The run from the plateau did not reach the lake");
    control.warp = { position: [4500, 15, 3850], heading: 0 };
    await game.step();
    await cruise(320);
    const dock = await worker.inspect();
    if (dock.streamedBodies < 45) throw Error("Missing station bodies after warp");
    const x = -1890,
      z = 5010;
    control.warp = { position: [x, heightAt(x, z) + 24, z], heading: -1.767 };
    await game.step();
    await cruise(1950);
    const final = await worker.inspect();
    if (final.streamedBodies !== 9 || world.inspect().total !== 10)
      throw Error("Old station colliders were retained");
    if (get()[0] > -10000 || final.tick !== game.tick)
      throw Error("Canyon run did not advance with the game clock");
    costs.sort((a, b) => a - b);
    return {
      ticks: game.tick,
      top,
      min,
      p99: costs[Math.floor(costs.length * 0.99)],
      peak: costs.at(-1),
      onStation: dock.streamedBodies,
      after: final.streamedBodies,
      snapshot: final.snapshotBytes,
    };
  }
  const metrics = await run().finally(() => game.dispose());
  if (memory.status().count) throw Error("Flight resources retained after Worker disposal");
  return metrics;
}

export async function tour() {
  const game = new Game<SurveyInput>();
  const memory = new Memory();
  const { world } = game;
  const url = new URL("./basin.bin.gz", document.baseURI);
  const { heightAt } = await withPackedBytes({ ...survey, url }, memory, (bytes) =>
    heightmap({ ...plateau, values: decodeRelief(bytes, side) }),
  );
  const colliders = [...stationHulls(heightAt), ...outcrops(heightAt)];
  const { id, physics, plugin, canWarp } = createFlight<SurveyInput>(world, {
    heightAt,
    colliders,
    memory,
  });
  const solver = await createPhysicsWorker("./worker.js", { ...physics, memory });
  game
    .use(physicsSystem(solver))
    .use(plugin)
    .use(startSurvey(world, id, { heightAt, canWarp, colliders }));
  const state = world.singleton(mission);
  const vehicle = world.require(id, flight);
  async function run() {
    let jump = false,
      under = 0;
    let last = world.require(id, pose).position;
    game.send({ type: "launch" });
    while (game.tick < 60 * 480 && state.phase !== "report") {
      if (state.scanning !== state.locked) game.send({ type: "scan", down: state.locked });
      await game.step();
      const at = world.require(id, pose).position;
      if (distance(at, last) > 6) jump = true;
      if (Math.abs(at[0] + 7768) < 50 && Math.abs(at[2] - 6392) < 5 && at[1] < 320) under = at[1];
      if (vehicle.crashed) throw Error(`Impact near ${at.join(",")}`);
      last = at;
    }
    const { leg, recoveries, distance: range, phase, contacts } = state;
    const stats = await solver.inspect();
    if (stats.tick !== game.tick) throw Error("The solver and crew lost synchronization");
    return {
      leg,
      recoveries,
      range,
      phase,
      under,
      jump,
      contacts,
      ticks: game.tick,
      ram: memory.status().ram.peak,
    };
  }
  const metrics = await run().finally(() => game.dispose());
  if (memory.status().count) throw Error("Retained survey resources");
  return metrics;
}
