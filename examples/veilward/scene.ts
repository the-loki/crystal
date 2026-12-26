import { type Engine, type Frame, ResourceScope } from "@crystal/engine";
import { createGrove, floraSurfaceWGSL } from "@crystal/flora";
import type { Vec3 } from "@crystal/geometry";
import type { Batch } from "@crystal/renderer";
import type { Library } from "@crystal/scenery";
import { createLighting } from "@crystal/scenery/lighting";
import type { Screen } from "@crystal/scenery/mount";
import { loadScans, type Scans } from "@crystal/scenery/scans";
import { createStage, type Stage } from "@crystal/scenery/stage";
import { chime } from "./audio/mix.ts";
import { templeLight } from "./bounce.ts";
import { frameCamera } from "./camera.ts";
import { cast, finishing, portrait } from "./cast.ts";
import { clamp } from "./combat/path.ts";
import { projectiles } from "./combat/projectiles.ts";
import { warnings } from "./combat/threats.ts";
import { type Encounter, impact, sound, type Turn, ward } from "./combat/world.ts";
import { templeAssets, templeScan } from "./content.ts";
import type { WardInput } from "./controls/index.ts";
import { createFoes, foeSurfaceWGSL } from "./foes/index.ts";
import { type CombatStep, combatSurfaceWGSL, createCombatFX } from "./fx/index.ts";
import { createHero, heroSockets, heroSurfaceWGSL } from "./hero/index.ts";
import { conditions, lanterns, weather } from "./lighting.ts";
import { createRain, rainSurfaceWGSL, thunder } from "./rain/index.ts";
import { createSeals, sealSurfaceWGSL } from "./seals/index.ts";
import { createTemple, templeSurfaceWGSL } from "./temple/index.ts";
import { createWild, wildSurfaceWGSL } from "./wild/index.ts";

const surfaces = [
  heroSurfaceWGSL,
  foeSurfaceWGSL,
  templeSurfaceWGSL,
  floraSurfaceWGSL,
  wildSurfaceWGSL,
  rainSurfaceWGSL,
  combatSurfaceWGSL,
  sealSurfaceWGSL,
].join("\n");
type Game = Engine<WardInput>;
function valley(game: Game, stage: Stage, art: Library) {
  const memory = game.resources,
    { renderer } = stage.view,
    { device } = game.surface;
  return ResourceScope.build((scope) => {
    const temple = scope.own(createTemple(renderer, art, { device, memory }));
    const wild = scope.own(createWild(renderer, art, { device, memory }));
    const grove = scope.own(
      createGrove(renderer, [...temple.plants, ...wild.plants], {
        device,
        memory,
        wind: 0.38,
        detail: 0.78,
      }),
    );
    const seals = scope.own(createSeals(renderer, { memory }));
    const fixed = [...temple.batches, ...wild.batches];
    function update(s: Encounter, eye: Vec3, time: number, storm: number) {
      const title = s.phase === "title";
      const elapsed = (tick: number) =>
        tick < 0 ? 0 : tick === 0 ? 60 : Math.max(0, time - tick / 60);
      const court = elapsed(s.courtClear),
        span = elapsed(s.spanClear);
      temple.update(
        eye,
        time,
        storm,
        title ? [3, 3, 3] : [court, span, s.phase === "victory" ? elapsed(s.ended) : 0],
      );
      wild.update(eye, time);
      grove.update(eye, time);
      seals.update(eye, time, title ? [1, 1] : [clamp(court / 0.85), clamp(span / 0.85)]);
      return [...fixed, ...grove.batches, ...seals.batches];
    }
    function stats() {
      return { wild: wild.stats, temple: temple.stats, grove: grove.stats, seals: seals.stats };
    }
    return { stats, update };
  });
}

function production(game: Game, stage: Stage, scans: Scans) {
  const { art } = scans;
  const world = game.world,
    memory = game.resources,
    { device } = game.surface;
  const { view } = stage,
    { renderer } = view;
  return ResourceScope.build((scope) => {
    const valleyScene = scope.own(valley(game, stage, art));
    const hero = scope.own(createHero(renderer, memory));
    const foes = scope.own(createFoes(renderer));
    const rain = scope.own(createRain(renderer, { device, memory }));
    const effects = scope.own(createCombatFX(renderer, { memory }));
    let hazards: Pick<CombatStep, "projectiles" | "warnings"> = {};
    let previous = -1,
      cut = "",
      revision = -1,
      results = false;
    function step(step: Turn) {
      const s = world.singleton(ward);
      const complete = portrait(s);
      if (s.revision !== revision || complete !== results) {
        results = complete;
        effects.reset();
        rain.reset();
        hazards = {};
        revision = s.revision;
      }
      if (s.phase === "title" || results) return;
      const time = step.tick * step.dt;
      if (thunder(time)) sound(step, "thunder");
      const actors = cast(world, time, 1);
      for (const {
        value: { kind },
      } of step.events.read(chime)) {
        if (kind !== "step" && kind !== "land" && kind !== "roll") continue;
        const { hero } = actors;
        const [a, b] = heroSockets(hero).feet;
        const sole = a[1] <= b[1] ? a : b;
        rain.footprint(sole, time, hero.yaw, kind === "step" ? 1 : 1.68);
        break;
      }
      hazards = { projectiles: projectiles(world), warnings: warnings(world, s) };
      effects.step({
        time,
        ...actors,
        hits: Array.from(step.events.read(impact), (e) => e.value),
        ...hazards,
      });
    }
    let displayed: readonly Batch[] = [];
    function draw(frame: Frame) {
      const s = world.singleton(ward);
      const alpha = game.inspect().paused ? 1 : frame.alpha;
      const time = Math.max(0, frame.time + (alpha - 1) / game.hz);
      const actors = cast(world, time, alpha);
      const { camera, target } = frameCamera(
        s,
        actors.hero,
        frame.width / frame.height,
        alpha,
        actors.foes,
      );
      const key = `${s.revision}.${finishing(s) ? "play" : s.phase}`;
      const resetHistory = key !== cut || Math.abs(time - previous) > 0.125;
      const { storm, ...climate } = conditions(s, actors);
      const batches = valleyScene.update(s, camera.position, time, storm);
      const sockets = hero.update(actors.hero);
      const enemies = foes.update(actors.foes);
      rain.update(camera.position, target, time, 0.72 + 0.28 * storm);
      const lights = lanterns(s, actors, sockets.tip);
      lights.push(...effects.update(camera.position, time));
      batches.push(...hero.batches, ...foes.batches, ...rain.batches, ...effects.batches);
      displayed = batches;
      stage.render(frame, {
        ...climate,
        camera,
        time,
        batches,
        lights,
        resetHistory,
      });
      cut = key;
      previous = time;
      return { heads: enemies.map((e) => e.head), camera, time, hazards };
    }
    async function stats() {
      const {
        instances,
        batches,
        visible,
        visibleByBatch,
        uploadedBytes,
        occluded,
        occlusionLevels,
      } = await renderer.readStats();
      return {
        instances,
        batches,
        visible,
        uploadedBytes,
        occluded,
        occlusionLevels,
        ...valleyScene.stats(),
        effects: effects.stats,
        hero: hero.stats,
        foes: foes.stats,
        rain: rain.stats,
        lights: await stage.lights.readStats(),
        assets: art.stats,
        geometry: await scans.measure(displayed, visibleByBatch),
      };
    }
    return { step, draw, stats };
  });
}

export function createScene(game: Engine<WardInput>, screen: Screen) {
  const { resolution, blur } = screen;
  return ResourceScope.load(async (scope) => {
    const memory = game.resources;
    const lighting = scope.own(
      await createLighting(game.surface.device, memory, [14, 7, 16], templeLight()),
    );
    const stage = scope.own(
      createStage(game.surface, memory, {
        sky: weather,
        resolution,
        fog: "volume",
        indirect: 0.82,
        irradiance: lighting.volume,
        grade: {
          stops: 0.13,
          kelvin: 6580,
          tint: 0.04,
          toe: 0.68,
          shoulder: 0.32,
          saturation: 1.21,
          bleach: 0.41,
          shadows: [-0.1, 0.01, 0.11],
          highlights: [0.08, 0.045, -0.1],
        },
        surfaceWGSL: surfaces,
        motion: { mode: blur ? "half" : "off", shutter: 0.25, maxRadius: 9 },
      }),
    );
    const scans = scope.own(
      await loadScans(game.surface.device, memory, stage, templeAssets, templeScan, screen),
    );
    const show = scope.own(production(game, stage, scans));
    return {
      step: show.step,
      draw: show.draw,
      stats: show.stats,
      operations: [...stage.operations(), ...scans.operations, ...lighting.operations],
    };
  });
}
