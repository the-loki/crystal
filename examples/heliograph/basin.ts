import type { Optional, World } from "@crystal/core";
import { LocalReflections } from "@crystal/environment/local";
import { plane, transform } from "@crystal/geometry";
import type { GPUFrame, Surface } from "@crystal/gpu";
import { virtualTextureOperations } from "@crystal/pages/texture/agent";
import { partitionOperations } from "@crystal/partition/agent";
import {
  type Batch,
  type Frame,
  type SurfaceProgram,
  type Vec3,
  worldNoiseWGSL,
} from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { GeometryMode } from "@crystal/scenery";
import { createLighting } from "@crystal/scenery/lighting";
import { loadScans } from "@crystal/scenery/scans";
import { createStage, type Resolution } from "@crystal/scenery/stage";
import { VirtualShadows } from "@crystal/shadows";
import { shadowOperations } from "@crystal/shadows/agent";
import type { SkyOptions } from "@crystal/sky";
import { AerialClouds } from "@crystal/sky/aerial";
import { aerialOperations, auroraOperations, cloudShadowOperations } from "@crystal/sky/agent";
import { Aurora } from "@crystal/sky/aurora";
import { CloudShadows } from "@crystal/sky/shadows";
import { inspectionOperations } from "@crystal/view/agent";
import { rainRipplesWGSL, waterWGSL } from "@crystal/water";
import { clear } from "./atmosphere.ts";
import { createCockpit, type Instruments } from "./cockpit/index.ts";
import { type Controls, craftSurfaceWGSL, createCraft } from "./craft/index.ts";
import { createFlora, floraSurfaceWGSL } from "./flora/index.ts";
import { grid, indirect } from "./lighting.ts";
import { createWetland } from "./oasis/placement.ts";
import { createStations, type Readings, stationHulls, stationMaterials } from "./stations.ts";
import { telemetry } from "./telemetry.ts";
import { desertMaterials, rockDirectory } from "./terrain/content.ts";
import { stoneSurfaceWGSL } from "./terrain/earth.ts";
import { createGround } from "./terrain/ground.ts";
import { allowsRock, createScree, rockBatches } from "./terrain/rocks.ts";
import { createRelief } from "./terrain/surface-cache.ts";
import { createWake, wakeSurfaceWGSL } from "./wake/index.ts";
import { createClimate } from "./weather/climate.ts";
import { lightning } from "./weather/lightning.ts";
import { shower } from "./weather/rain.ts";
import { forecast, surfaceWeather, waveWind } from "./weather/sky.ts";

interface Surveyor extends Omit<Controls, "time"> {
  velocity: Vec3;
  position: Vec3;
  model: Float32Array;
}
export interface Observation extends Pick<Frame, "camera" | "resetHistory"> {
  time: number;
  active: number;
  readings?: Readings;
  transit?: number;
  hour?: number;
  sky?: SkyOptions;
  craft?: Surveyor;
  onboard?: boolean;
  cockpit?: Pick<Instruments, "flight" | "target">;
}
interface Options {
  world: World;
  resolution?: Resolution;
  geometry?: GeometryMode;
  blur?: boolean;
  bounce?: boolean;
  local?: boolean;
  lightning?: boolean;
  aurora?: boolean;
  rain?: boolean;
  progress?: (fraction: number) => void;
}

const materials: SurfaceProgram = () => {
  return {
    functions: worldNoiseWGSL + waterWGSL + rainRipplesWGSL,
    body: [
      stoneSurfaceWGSL,
      craftSurfaceWGSL,
      floraSurfaceWGSL,
      ...stationMaterials,
      wakeSurfaceWGSL,
    ].join("\n"),
  };
};

async function setup(
  surface: Pick<Surface, "device" | "format">,
  memory: Memory,
  scope: ResourceScope,
  options: Options,
) {
  const { device } = surface;
  const shadow = new VirtualShadows({
    maxLevel: 10,
    pageSize: 256,
    capacity: 96,
    maxWrites: 12,
    snapLevel: 4,
    feedback: "depth",
  });
  const relief = scope.own(await createRelief(device, memory, scope));
  const light =
    options.bounce === false
      ? undefined
      : scope.own(await createLighting(device, memory, grid, indirect()));
  const aurora =
    options.aurora === false ? undefined : scope.own(new Aurora(device, { memory, width: 2048 }));
  const stage = scope.own(
    createStage(surface, memory, {
      sky: clear,
      ...(aurora && { layer: aurora }),
      skyHz: 60,
      motion: { mode: options.blur === false ? "off" : "half" },
      ...(light && { irradiance: light.volume }),
      ...(options.local !== false && {
        local: (probe) => {
          const capture = new LocalReflections(device, probe, {
            size: 128,
            capacity: 8192,
            memory,
          });
          capture.configure({ range: 62, radius: 17, strength: 0.56 });
          return capture;
        },
      }),
      grade: {
        kelvin: 6890,
        shadows: [-0.094, 0.083, 0.168],
        highlights: [0.023, 0.008, -0.026],
        saturation: 1.041,
        toe: 0.484,
        shoulder: 0.699,
        bleach: 0.277,
        vignette: 0.147,
        grain: 0.003,
      },
      cloudShadows: (sky) =>
        new CloudShadows(device, sky, {
          memory,
          span: 61440,
          size: 768,
          strength: 0.82,
          steps: 32,
        }),
      fog: "volume",
      shadow,
      material: relief.binding,
      resolution: options.resolution ?? "native",
      surfaceWGSL: materials,
    }),
  );
  stage.reflections.configure({
    steps: 100,
    strength: 0.86,
    thickness: 1.25,
    distance: 2750,
    maxRoughness: 0.462,
  });
  const { renderer } = stage.view;
  const clouds = scope.own(
    new AerialClouds(device, stage.sky, { memory, mode: "full", steps: 56 }),
  );
  scope.defer(clouds.attach(stage.view));

  return { stage, shadow, relief, light, clouds, renderer, aurora };
}

async function loadBasin(
  surface: Pick<Surface, "device" | "format">,
  memory: Memory,
  options: Options,
  scope: ResourceScope,
) {
  const { device } = surface;
  const { stage, shadow, relief, light, clouds, renderer, aurora } = await setup(
    surface,
    memory,
    scope,
    options,
  );
  const scans = scope.own(
    await loadScans(device, memory, stage, desertMaterials, rockDirectory, {
      geometry: options.geometry ?? "virtual",
      progress: (v) => options.progress?.(v * 0.42),
    }),
  );
  const instruments = scope.own(
    telemetry(device, surface.format, { memory, view: stage.view, scans, shadow, relief }),
  );
  const ground = scope.own(await createGround(device, renderer, memory, scans.art));
  const { heightAt } = ground;
  const climate = scope.own(createClimate(options.world, memory, heightAt));
  const wetland = scope.own(createWetland(heightAt, memory));
  const districts = scope.own(createScree(options.world, memory, heightAt, wetland.allowsPlant));
  const rocks = rockBatches(scans.art, districts);
  options.progress?.(0.69);
  const dry: typeof allowsRock = (x, z, r) => allowsRock(x, z, r) && wetland.allowsPlant(x, z, r);
  const flora = scope.own(createFlora(renderer, heightAt, dry, memory));
  const stations = scope.own(createStations(renderer, wetland, memory));
  const rain = options.rain === false ? undefined : scope.own(shower(device, renderer, memory));
  const bolts =
    options.lightning === false ? undefined : scope.own(lightning(renderer, climate.front, memory));
  const wake = scope.own(createWake(renderer, wetland.heightAt, memory, wetland.levelAt));
  const craft = scope.own(createCraft(renderer));
  const water = stage.local
    ? scope.own(renderer.createMesh(plane(132, 132, [0.061, 0.244, 0.31, 1])))
    : undefined;
  function reflection(position: Vec3, structures: Batch[]) {
    const batches = structures.filter(
      (row) => row !== stations.water && !row.shadowOnly && !row.transparent,
    );
    const [x, y, z] = position;
    if (water && y < 62 && heightAt(x, z) < 0)
      batches.push({ mesh: water, instances: [{ model: transform([x, 0, z]) }] });
    return { position, threshold: 6, batches };
  }
  options.progress?.(1);
  const operations = [
    ...stage.operations(),
    ...inspectionOperations(instruments.lens, "stage.inspect"),
    ...climate.operations,
    ...(aurora ? auroraOperations(aurora, "stage.aurora", stage.invalidateSky) : []),
    ...(light?.operations ?? []),
    ...(stage.cloudShadows ? cloudShadowOperations(stage.cloudShadows, "stage.clouds.shadow") : []),
    ...scans.operations,
    ...ground.operations,
    ...partitionOperations(districts.partition),
    ...virtualTextureOperations(relief, "terrain.relief"),
    ...shadowOperations(shadow, "stage.shadows"),
    ...aerialOperations(clouds, "stage.clouds"),
  ];
  return {
    stage,
    shadow,
    relief,
    light,
    clouds,
    renderer,
    aurora,
    scans,
    instruments,
    ground,
    wetland,
    climate,
    districts,
    rocks,
    flora,
    stations,
    rain,
    bolts,
    wake,
    craft,
    reflection,
    operations,
  };
}

type Runtime = Awaited<ReturnType<typeof loadBasin>>;

function inspectWorld(runtime: Runtime) {
  const {
    stage,
    light,
    ground,
    districts,
    stations,
    rocks,
    flora,
    wake,
    bolts,
    rain,
    aurora,
    scans,
    shadow,
    relief,
    clouds,
  } = runtime;
  return {
    ...(stage.local && { local: stage.local.inspect() }),
    ...(light && { irradiance: light.volume.inspect() }),
    map: ground.map.stats(),
    partition: districts.partition.stats(),
    districts: stations.inspect(),
    stones: rocks.counts(),
    flora: flora.inspect(),
    wake: wake.inspect(),
    weather: {
      ...(bolts?.inspect() ?? { energy: 0, lights: 0, segments: 0 }),
      ...(rain && { rain: rain.inspect() }),
      ...(aurora && { aurora: aurora.inspect() }),
    },
    scans: scans.inspect(),
    shadows: shadow.stats(),
    relief: relief.stats(),
    clouds: clouds.inspect(),
    ...(stage.cloudShadows && { skyShadow: stage.cloudShadows.inspect() }),
    lights: stage.lights.count,
  };
}

function presentation(runtime: Runtime, scope: ResourceScope) {
  const {
    stage,
    shadow,
    relief,
    renderer,
    aurora,
    scans,
    instruments,
    ground,
    climate,
    rocks,
    flora,
    stations,
    rain,
    bolts,
    wake,
    craft,
    reflection,
  } = runtime;
  let cockpit: Optional<ReturnType<typeof createCockpit>>;
  let seated = false;
  let displayed: readonly Batch[] = [];
  let observer: Optional<{
    position: Vec3;
    viewProjection: number[];
    time: number;
    hour: number;
    width: number;
    height: number;
    eclipse: number;
    rain: number;
    sand: number;
  }>;
  let pending: Promise<unknown> = Promise.resolve();
  function render(frame: GPUFrame, shot: Observation) {
    const { camera, time, active, craft: pose, transit } = shot;
    const eye = camera.position;
    if (pose) craft.update(pose.model, { ...pose, time });
    relief.update();
    const eclipse = transit === undefined ? 0 : 1 - Math.abs(2 * transit - 1);
    const region = climate.sample(eye);
    if (shot.hour !== undefined) region.hour = shot.hour;
    const { darkness, ...weather } = forecast(region, eclipse, transit);
    const structures = stations.update({
      eye,
      time,
      active,
      eclipse,
      darkness: Math.max(eclipse, darkness),
      craft: pose?.position ?? [0, 6000, 0],
      throttle: pose?.throttle ?? 0,
      readings: shot.readings ?? {},
      wind: waveWind(region, time),
    });
    if (shot.cockpit && !cockpit) cockpit = scope.own(createCockpit(renderer));
    seated = !!shot.cockpit;
    const batches = [
      ...ground.update(frame, eye),
      ...rocks.update(eye),
      ...flora.update(eye, time),
      ...structures,
      ...(bolts?.update(eye, time, region.rain) ?? []),
      ...wake.update(eye, time, shot.onboard ? undefined : pose, shot.resetHistory),
      ...(pose && !shot.onboard ? craft.batches : []),
      ...(cockpit && shot.cockpit
        ? cockpit.update({
            ...shot.cockpit,
            eye,
            time,
            scan: active,
            darkness: Math.max(eclipse, darkness),
          })
        : []),
      ...(rain?.update(frame, eye, time, region.rain, pose?.velocity) ?? []),
    ];
    const flash = bolts?.cloud();
    displayed = batches;
    stage.render(frame, {
      time,
      camera,
      batches,
      ...(stage.local && { reflection: reflection(pose?.position ?? eye, structures) }),
      lights: [...stations.lights(), ...(bolts?.lights() ?? [])],
      ...weather,
      surfaceParams: surfaceWeather(region, bolts?.inspect().energy ?? 0, time),
      sky: {
        ...weather.sky,
        ...(!aurora && { upper: 0 }),
        ...(flash && { clouds: { ...weather.sky.clouds, flash } }),
        ...shot.sky,
      },
      resetHistory: !!shot.resetHistory,
      environment: {
        bakedIntensity: 1 - 0.86 * darkness,
        shadowCenter: [eye[0], 0, eye[2]],
        shadowRadius: 16384,
      },
    });
    const read = relief.capture(frame.encoder);
    frame.afterSubmit(() => {
      observer = {
        position: [...eye],
        viewProjection: Array.from(camera.viewProjection),
        time,
        hour: transit === undefined ? region.hour : 17,
        width: frame.width,
        height: frame.height,
        eclipse,
        rain: region.rain,
        sand: region.sand,
      };
      pending = Promise.all([shadow.collect(), read()]);
      pending.catch(() => {});
    });
  }
  async function settle() {
    await pending;
    await Promise.all([relief.settle(), scans.settle()]);
  }
  async function stats() {
    const { visibleByBatch, ...stats } = await renderer.readStats();
    const geometry = await scans.measure(displayed, visibleByBatch);
    return { ...inspect(), ...stats, geometry, ...(observer && { observer }) };
  }
  function inspect() {
    return {
      ...inspectWorld(runtime),
      ...(cockpit && { cockpit: { ...cockpit.inspect(), visible: seated } }),
    };
  }
  return {
    render,
    inspect,
    stats,
    settle,
    readout(width: number, height: number) {
      return instruments.read(
        width,
        height,
        displayed.reduce((sum, b) => sum + b.instances.length, 0),
      );
    },
  };
}

export function createBasin(
  surface: Pick<Surface, "device" | "format">,
  memory: Memory,
  options: Options,
) {
  return ResourceScope.load(async (scope) => {
    const runtime = await loadBasin(surface, memory, options, scope);
    const { ground, wetland, operations, stage, climate, districts, instruments } = runtime;
    const { heightAt } = ground;
    return {
      operations,
      stage,
      tune: instruments.tune,
      ...presentation(runtime, scope),
      heightAt: wetland.heightAt,
      levelAt: wetland.levelAt,
      reliefAt: wetland.reliefAt,
      terrain: heightAt,
      partition: districts.partition,
      climate,
      follow(position: Vec3) {
        districts.follow(position);
        climate.follow(position);
      },
      boxes: [...districts.boxes, ...stationHulls(heightAt, wetland)],
    };
  });
}
export type Basin = Awaited<ReturnType<typeof createBasin>>;
