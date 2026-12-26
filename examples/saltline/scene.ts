import { type Engine, type Frame, ResourceScope } from "@crystal/engine";
import { LocalReflections } from "@crystal/environment/local";
import { createGrove, floraSurfaceWGSL } from "@crystal/flora";
import { transform, type Vec3 } from "@crystal/geometry";
import type { Light } from "@crystal/lights";
import { interpolatePose, interpolateWheels, vehicleState } from "@crystal/physics";
import type { Batch } from "@crystal/renderer";
import type { Library } from "@crystal/scenery";
import { createLighting } from "@crystal/scenery/lighting";
import type { Screen } from "@crystal/scenery/mount";
import { loadScans, type Scans } from "@crystal/scenery/scans";
import { createStage, type Stage } from "@crystal/scenery/stage";
import { cloudShadowOperations } from "@crystal/sky/agent";
import { CloudShadows } from "@crystal/sky/shadows";
import { withPackedBytes } from "@crystal/streaming";
import { createBeacon, islandGarden } from "./beacon.ts";
import { arcadeLight } from "./bounce.ts";
import { chaseView } from "./camera.ts";
import { carSurfaceWGSL, createCar, groupCars } from "./car/index.ts";
import { circuitSurfaceWGSL, createCircuit } from "./circuit.ts";
import { coastAssets, coastScan, ridgeAtlas } from "./content.ts";
import { createCrowd } from "./festival/crowd.ts";
import { liveries, type RaceInput, race, racer } from "./field.ts";
import { createSpeedFx, speedSurfaceWGSL } from "./fx/index.ts";
import { createGallery, galleryLights } from "./gallery.ts";
import { createGates, gateSurfaceWGSL } from "./gates.ts";
import { createIslands, islandSurfaceWGSL } from "./islands.ts";
import { appendLamps } from "./lamps.ts";
import { coastLight, coastMist } from "./light.ts";
import { createMarina, marinaSurfaceWGSL } from "./marina/index.ts";
import { createRiviera, rivieraSurfaceWGSL } from "./riviera.ts";
import { trackPosition } from "./road.ts";
import { createSea, seaSurfaceWGSL } from "./sea.ts";
import { createFestival } from "./sprint.ts";
import { createTown, townSurfaceWGSL } from "./town/index.ts";
import { createViaduct } from "./viaduct.ts";

const shaders = [
  circuitSurfaceWGSL,
  carSurfaceWGSL,
  gateSurfaceWGSL,
  speedSurfaceWGSL,
  seaSurfaceWGSL,
  islandSurfaceWGSL,
  marinaSurfaceWGSL,
  floraSurfaceWGSL,
  rivieraSurfaceWGSL,
  townSurfaceWGSL,
].join("\n");

function landscape(engine: Engine<RaceInput>, stage: Stage, art: Library) {
  const { device } = engine.surface,
    memory = engine.resources,
    { renderer } = stage.view;
  return ResourceScope.load(async (scope) => {
    const circuit = scope.own(createCircuit(renderer, art));
    const span = scope.own(createViaduct(renderer));
    const islands = scope.own(
      await withPackedBytes(
        { ...ridgeAtlas, url: new URL("./assets/ridges.bin.gz", document.baseURI) },
        memory,
        (bytes) => createIslands(renderer, art, bytes),
      ),
    );
    const beacon = scope.own(createBeacon(renderer));
    const marina = scope.own(createMarina(renderer));
    const sea = scope.own(createSea(device, stage.view, memory, marina.waterlines));
    const riviera = scope.own(createRiviera(renderer, art));
    const town = scope.own(createTown(renderer, { device, memory }));
    const grove = scope.own(
      createGrove(renderer, [...riviera.plants, ...town.plants, ...islandGarden()], {
        device,
        memory,
        wind: 0.61,
        seed: 15,
      }),
    );
    const gallery = scope.own(createGallery(renderer, art));
    const crowd = scope.own(createCrowd(renderer, memory));
    const festival = scope.own(createFestival(renderer, device, memory));
    const permanent = [
      ...circuit.batches,
      ...gallery.batches,
      ...span.batches,
      ...festival.batches,
      ...beacon.batches,
      ...islands.batches,
      ...sea.batches,
    ];
    function update(eye: Vec3, time: number, d: number) {
      beacon.update(time);
      marina.update(time, eye);
      riviera.update(eye);
      town.update(eye);
      grove.update(eye, time);
      return [
        ...permanent,
        ...riviera.batches,
        ...town.batches,
        ...grove.batches,
        ...marina.batches,
        ...crowd.update(eye, time, d),
      ];
    }
    function stats() {
      return {
        town: town.stats,
        spectators: crowd.count,
        grove: grove.stats,
        cliffs: riviera.levels(),
        harbor: marina.batches.reduce((n, b) => n + b.instances.length, 0),
      };
    }
    const reflected = [
      ...town.reflections,
      ...gallery.batches,
      ...festival.batches,
      ...span.batches,
      ...circuit.batches,
    ];
    return { update, stats, reflected };
  });
}

function scenery(engine: Engine<RaceInput>, scans: Scans, stage: Stage) {
  const { art } = scans;
  return ResourceScope.load(async (scope) => {
    const { view } = stage,
      { renderer } = view,
      world = engine.world;
    const land = scope.own(await landscape(engine, stage, art));
    const gates = scope.own(createGates(renderer));
    const fx = createSpeedFx(renderer, engine.resources);
    scope.defer(fx.dispose);
    const cars = liveries.map(({ paint }, index) =>
      scope.own(createCar(renderer, { paint, id: index, lod: index ? "rival" : "hero" })),
    );
    const grid = groupCars(cars),
      hero = groupCars(cars.slice(0, 1));
    let cameraKey = "",
      previous = -1;
    let displayed: readonly Batch[] = [];
    function draw(frame: Frame) {
      const { width, height } = frame;
      const s = world.singleton(race);
      const drivers = s.cars.map((id) => world.require(id, racer));
      const player = drivers[0];
      const alpha = engine.inspect().paused ? 1 : frame.alpha;
      const lag = (1 - alpha) / engine.hz;
      const time = Math.max(0, frame.time - lag);
      const poses = s.cars.map((id) => interpolatePose(world, id, alpha));
      const { camera: cam, distance: d } = chaseView(s, player, poses[0], width / height, lag);
      const lights: Light[] = galleryLights(d);
      for (const [i, car] of cars.entries()) {
        const base = poses[i];
        const model = transform(base.position, base.rotation);
        if (!i || s.phase !== "showcase") appendLamps(lights, model, drivers[i], d);
        car.update(
          model,
          interpolateWheels(world, s.cars[i], alpha),
          drivers[i].brake,
          drivers[i].boost,
        );
      }
      const batches = land.update(cam.position, time, d);
      gates.update(d, player.lastGate);
      batches.push(
        ...(s.phase === "showcase" ? hero : grid),
        ...gates.batches,
        ...fx.update(cam.position, time, alpha),
      );
      const key = `${s.phase}.${s.camera}.${player.recoveries}`;
      const reset = key !== cameraKey || Math.abs(time - previous) > 0.125;
      const focus = trackPosition(d + 23, 0, 0.6);
      displayed = batches;
      stage.render(frame, {
        time,
        camera: cam,
        batches,
        lights,
        resetHistory: reset,
        reflection: {
          position: trackPosition(d, player.lane, 0.97),
          threshold: 0.2,
          staticRevision: 0,
          batches: land.reflected,
        },
        environment: {
          shadowCenter: focus,
          shadowRadius: 68,
          shadowBias: 0.000085,
          exposure: 1,
        },
        fog: coastMist,
        ao: { radius: 1.12, intensity: 1.16 },
        post: {
          bloom: 0.076 + player.boost * 0.018,
          threshold: 1.15,
          exposure: 1.05,
          contrast: 1.008,
          saturation: 1.014,
          sharpness: 0.18,
          vignette: 0.17 + player.boost * 0.08,
        },
      });
      previous = time;
      cameraKey = key;
      return { session: s, drivers, car: world.get(s.cars[0], vehicleState), time };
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
        assets: art.stats,
        geometry: await scans.measure(displayed, visibleByBatch),
        effects: fx.stats,
        ...land.stats(),
        vehicles: cars.map((car) => car.triangles),
        tsr: view.temporal?.inspect(),
        lights: await stage.lights.readStats(),
      };
    }
    return { stats, draw, systems: fx.systems };
  });
}

export function createScene(engine: Engine<RaceInput>, screen: Screen) {
  const { resolution, blur } = screen;
  return ResourceScope.load(async (scope) => {
    const memory = engine.resources;
    const lighting = scope.own(
      await createLighting(engine.surface.device, memory, [10, 6, 14], arcadeLight()),
    );
    const params = new URLSearchParams(location.search);
    const stage = scope.own(
      createStage(engine.surface, memory, {
        foreground: true,
        motion: { mode: blur ? "half" : "off" },
        ...coastLight(params.get("light") ?? ""),
        indirect: 1.35,
        ...(params.get("cloudShadows") !== "off" && {
          cloudShadows: (sky) =>
            new CloudShadows(engine.surface.device, sky, {
              memory,
              span: 5952,
              size: 384,
              steps: 28,
              strength: 0.382,
            }),
        }),
        ...(params.get("reflections") !== "sky" && {
          local: (probe) => {
            const capture = new LocalReflections(engine.surface.device, probe, {
              size: 128,
              capacity: 4096,
              memory,
            });
            capture.configure({ range: 54, radius: 10, strength: 0.67 });
            return capture;
          },
        }),
        irradiance: lighting.volume,
        surfaceWGSL: shaders,
        resolution,
      }),
    );
    stage.reflections.configure({
      distance: 138,
      steps: 74,
      thickness: 0.264,
      strength: 0.68,
      edge: 0.112,
    });
    const scans = scope.own(
      await loadScans(engine.surface.device, memory, stage, coastAssets, coastScan, screen),
    );
    const content = scope.own(await scenery(engine, scans, stage));
    return {
      systems: content.systems,
      operations: [
        ...stage.operations(),
        ...scans.operations,
        ...lighting.operations,
        ...(stage.cloudShadows
          ? cloudShadowOperations(stage.cloudShadows, "stage.clouds.shadow")
          : []),
      ],
      draw: content.draw,
      stats: content.stats,
    };
  });
}
