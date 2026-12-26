import { type Optional, type Plugin, randomStream, type World } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import type { Batch } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { type RaceInput, type RaceStep, race } from "../field.ts";
import { boost, jetParticles } from "./boost.ts";
import { bursts, papers, waves } from "./bursts.ts";
import { layers, type Port, streaks } from "./layers.ts";
import { skid, tireViews } from "./rubber.ts";

export { speedSurfaceWGSL } from "./surface.ts";

const seed = 17021;
export function createSpeedFx(renderer: Port, memory?: Memory) {
  const fx = layers(renderer, memory);
  let world: Optional<World>;
  let random = randomStream(seed);
  let disposed = false;
  const batches: Batch[] = [];
  let dirty = true,
    flames = 0;
  const previous = [NaN, NaN, NaN, NaN, NaN];
  function reset() {
    random = randomStream(seed);
    for (const pool of fx.pools) pool.update(60);
    for (const item of fx.items) item.clear();
    batches.length = flames = 0;
  }
  function tick(step: RaceStep) {
    if (disposed) return;
    world = step.world;
    dirty = true;
    if (step.inputs.some((x) => x.type === "restart")) reset();
    const s = world.singleton(race);
    if (s.phase === "showcase" || s.phase === "countdown") return;
    for (const pool of fx.pools) pool.update(step.dt);
    jetParticles(world, fx, random);
    skid(step, fx, random);
    bursts(fx, step, random);
  }
  function update(eye: Vec3, time: number, alpha = 1) {
    if (disposed) throw Error("Speed effects disposed");
    if (!Number.isFinite(time) || !eye.every(Number.isFinite) || !(alpha >= 0 && alpha <= 1))
      throw RangeError("Invalid speed effect view");
    if (!world) return batches;
    if (
      !dirty &&
      previous[0] === eye[0] &&
      previous[1] === eye[1] &&
      previous[2] === eye[2] &&
      previous[3] === time &&
      previous[4] === alpha
    )
      return batches;
    for (let i = 0; i < 3; i++) previous[i] = eye[i];
    previous[3] = time;
    previous[4] = alpha;
    dirty = false;
    batches.length = 0;
    for (const item of fx.items) item.clear();
    boost(world, fx, time, alpha);
    tireViews(fx, eye);
    streaks(fx.embers, eye, 0.0095);
    streaks(fx.sparks, eye, 0.032);
    streaks(fx.shards, eye, 0.011);
    papers(fx);
    waves(fx);
    for (const item of fx.items) item.finish(batches);
    flames = fx.flames.count();
    return batches;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    world = undefined;
    batches.length = flames = 0;
    fx.destroy();
  }
  const system = { phase: "late", run: tick } as const;
  const plugin = {
    name: "saltline.speed",
    requires: ["saltline.race"],
    systems: [system],
    dispose,
  } satisfies Plugin<RaceInput>;
  return {
    ...plugin,
    update,
    batches,
    get stats() {
      const marks = fx.marks.pool.inspect().alive;
      const smoke = fx.smoke.pool.inspect().alive;
      const embers = fx.embers.pool.inspect().alive;
      const sparks = fx.sparks.pool.inspect().alive;
      const shards = fx.shards.pool.inspect().alive;
      const paper = fx.paper.pool.inspect().alive;
      const waves = fx.waves.pool.inspect().alive;
      const dropped = fx.pools.reduce((s, p) => s + p.inspect().dropped, 0);
      const alive = marks + smoke + embers + sparks + shards + paper + waves;
      return {
        flames,
        marks,
        smoke,
        embers,
        sparks,
        shards,
        paper,
        waves,
        alive,
        dropped,
        batches: batches.length,
      };
    },
  };
}
