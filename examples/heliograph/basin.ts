import type { GPUFrame, Surface } from "@crystal/gpu";
import { type Frame, type SurfaceProgram, type Vec3, worldNoiseWGSL } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { loadScans } from "@crystal/scenery/scans";
import { createStage, type Resolution } from "@crystal/scenery/stage";
import { VirtualShadows } from "@crystal/shadows";
import { shadowOperations } from "@crystal/shadows/agent";
import type { SkyOptions } from "@crystal/sky";
import { AerialClouds } from "@crystal/sky/aerial";
import { aerialOperations, cloudShadowOperations } from "@crystal/sky/agent";
import { CloudShadows } from "@crystal/sky/shadows";
import { virtualTextureOperations } from "@crystal/virtual-texture/agent";
import { clear, haze, post } from "./atmosphere.ts";
import { type Controls, craftSurfaceWGSL, createCraft } from "./craft/index.ts";
import { createLagoon, lagoonSurfaceWGSL } from "./lagoon/index.ts";
import { createQuarry, quarrySurfaceWGSL } from "./quarry/index.ts";
import { createSolar, solarSurfaceWGSL } from "./solar/index.ts";
import { desertMaterials, rockDirectory } from "./terrain/content.ts";
import { terrainBody, terrainFunctions } from "./terrain/earth.ts";
import { createGround } from "./terrain/ground.ts";
import { createRelief } from "./terrain/surface-cache.ts";

interface Surveyor extends Omit<Controls, "time"> {
  position: Vec3;
  model: Float32Array;
}
export interface Observation extends Pick<Frame, "camera" | "resetHistory"> {
  time: number;
  active: number;
  transit?: number;
  sky?: SkyOptions;
  craft?: Surveyor;
}
interface Options {
  resolution?: Resolution;
  progress?: (fraction: number) => void;
}

const materials: SurfaceProgram = (variant) => {
  const maps = variant !== "plain";
  return {
    functions: worldNoiseWGSL + (maps ? terrainFunctions : ""),
    body: [
      maps ? terrainBody : "",
      craftSurfaceWGSL,
      quarrySurfaceWGSL,
      lagoonSurfaceWGSL,
      solarSurfaceWGSL,
    ].join("\n"),
  };
};

function forecast({ sky, transit }: Observation, eclipse: number): SkyOptions {
  const clouds = clear.clouds;
  const opening = eclipse * eclipse * (3 - 2 * eclipse);
  return {
    ...clear,
    clouds: {
      ...clouds,
      coverage: clouds.coverage - 0.192 * opening,
      cirrus: clouds.cirrus * (1 - opening),
    },
    ...sky,
    ...(transit !== undefined && { eclipse: { progress: transit, inclination: 0.16 } }),
  };
}

export function createBasin(
  surface: Pick<Surface, "device" | "format">,
  memory: Memory,
  options: Options = {},
) {
  return ResourceScope.load(async (scope) => {
    const { device } = surface;
    const shadow = new VirtualShadows({
      maxLevel: 10,
      pageSize: 256,
      capacity: 96,
      maxWrites: 12,
      snapLevel: 4,
    });
    const relief = scope.own(await createRelief(device, memory, scope));
    const stage = scope.own(
      createStage(surface, memory, {
        sky: clear,
        grade: {
          kelvin: 6660,
          shadows: [-0.045, 0.065, 0.139],
          highlights: [0.023, 0.008, -0.026],
          saturation: 0.978,
          toe: 0.484,
          shoulder: 0.613,
          bleach: 0.491,
          vignette: 0.122,
          grain: 0.007,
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
    const { renderer } = stage.view;
    const clouds = scope.own(
      new AerialClouds(device, stage.sky, { memory, mode: "full", steps: 56 }),
    );
    scope.defer(clouds.attach(stage.view));
    const scans = scope.own(
      await loadScans(device, memory, stage, desertMaterials, rockDirectory, {
        geometry: "virtual",
        progress: (v) => options.progress?.(v * 0.42),
      }),
    );
    const ground = scope.own(await createGround(device, renderer, memory, scans.art));
    const { heightAt } = ground;
    options.progress?.(0.69);
    const lagoon = scope.own(createLagoon(renderer, heightAt));
    const solar = scope.own(createSolar(renderer, heightAt));
    const quarry = scope.own(createQuarry(renderer, heightAt));
    const craft = scope.own(createCraft(renderer));
    options.progress?.(1);
    const operations = [
      ...stage.operations(),
      ...(stage.cloudShadows
        ? cloudShadowOperations(stage.cloudShadows, "stage.clouds.shadow")
        : []),
      ...scans.operations,
      ...ground.operations,
      ...virtualTextureOperations(relief, "terrain.relief"),
      ...shadowOperations(shadow, "stage.shadows"),
      ...aerialOperations(clouds, "stage.clouds"),
    ];
    let pending: Promise<unknown> = Promise.resolve();
    function render(frame: GPUFrame, shot: Observation) {
      const { camera, time, active, craft: pose, transit } = shot;
      const eye = camera.position;
      if (pose) craft.update(pose.model, { ...pose, time });
      relief.update();
      const eclipse = transit === undefined ? 0 : 1 - Math.abs(2 * transit - 1);
      const batches = [
        ...ground.update(frame, eye),
        ...solar.update(eye, time, active, eclipse),
        ...quarry.update(eye, time, active),
        ...lagoon.update(eye, time, active, pose?.position ?? [0, 6000, 0]),
        ...(pose ? craft.batches : []),
      ];
      stage.render(frame, {
        time,
        camera,
        batches,
        lights: [...solar.lights(), ...quarry.lights()],
        sky: forecast(shot, eclipse),
        post: { ...post, exposure: post.exposure * (1 + 1.95 * eclipse ** 6) },
        fog: haze,
        resetHistory: !!shot.resetHistory,
        environment: { shadowCenter: [eye[0], 0, eye[2]], shadowRadius: 16384 },
      });
      const read = relief.capture(frame.encoder);
      frame.afterSubmit(() => {
        pending = Promise.all([shadow.collect(), read()]);
        pending.catch(() => {});
      });
    }
    async function settle() {
      await pending;
      await relief.settle();
    }
    function inspect() {
      return {
        map: ground.map.stats(),
        shadows: shadow.stats(),
        relief: relief.stats(),
        clouds: clouds.inspect(),
        skyShadow: stage.cloudShadows?.inspect(),
        lights: stage.lights.count,
      };
    }
    return { operations, stage, heightAt, render, settle, inspect };
  });
}
export type Basin = Awaited<ReturnType<typeof createBasin>>;
