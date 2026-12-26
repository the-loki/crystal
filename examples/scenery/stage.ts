import { AmbientOcclusion } from "@crystal/ao";
import type { Optional } from "@crystal/core";
import { EnvironmentProbe } from "@crystal/environment";
import { environmentOperations } from "@crystal/environment/agent";
import { Fog } from "@crystal/fog";
import type { GPUFrame, Surface } from "@crystal/gpu";
import { ForwardPlus, type Light } from "@crystal/lights";
import { lightOperations } from "@crystal/lights/agent";
import { MotionBlur, type MotionOptions } from "@crystal/motion";
import { motionOperations } from "@crystal/motion/agent";
import { Reflections } from "@crystal/reflections";
import { reflectionOperations } from "@crystal/reflections/agent";
import type { Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { Atmosphere, type SkyOptions } from "@crystal/sky";
import { skyOperations } from "@crystal/sky/agent";
import { TemporalUpscaler } from "@crystal/taa";
import { SceneView, type ViewFrame } from "@crystal/view";
import { viewOperations } from "@crystal/view/agent";

export type Resolution = "native" | "quality" | "balanced" | "performance";
interface StageOptions {
  invertedDepth?: boolean;
  motion?: MotionOptions;
  sky: SkyOptions;
  panorama?: number;
  surfaceWGSL?: string;
  indirect?: number;
  strength?: number;
  shadowSize?: number;
  resolution?: Resolution;
  fog?: "height" | "volume" | "off";
}
interface Shot extends Omit<ViewFrame, "width" | "height" | "time"> {
  time: number;
  lights?: readonly Light[];
}

function shaders(device: GPUDevice, memory: Memory) {
  return ResourceScope.build((scope) => {
    const fog = scope.own(new Fog(device, { memory }));
    const ao = scope.own(new AmbientOcclusion(device, { memory }));
    const temporal = scope.own(new TemporalUpscaler(device, { memory }));
    return { temporal, ao, fog };
  });
}
function weather(
  conditions: SkyOptions,
  overrides: SkyOptions,
  position: Vec3,
  time: number,
): SkyOptions {
  const clouds =
    typeof overrides.clouds === "object" && typeof conditions.clouds === "object"
      ? { ...conditions.clouds, ...overrides.clouds }
      : (overrides.clouds ?? conditions.clouds ?? false);
  return { ...conditions, ...overrides, clouds, position, time };
}

export function createStage(
  { device, format }: Pick<Surface, "device" | "format">,
  memory: Memory,
  options: StageOptions,
) {
  return ResourceScope.build((scope) => {
    const sky = scope.own(new Atmosphere(device, { width: options.panorama ?? 2048, memory }));
    const probe = scope.own(new EnvironmentProbe(device, { memory, size: 128, samples: 96 }));
    probe.configure({ intensity: options.indirect ?? 1 });
    const grid = new ForwardPlus({ maxLights: 128, maxPerTile: 24 });
    const effects = shaders(device, memory);
    let attached = false;
    scope.defer(() => {
      if (!attached) effects.destroy();
    });
    const view = scope.own(
      new SceneView(device, format, {
        invertedDepth: options.invertedDepth ?? false,
        memory,
        lights: grid,
        sky,
        indirect: probe,
        shadowSize: options.shadowSize ?? 4096,
        occlusion: true,
        temporal: effects.temporal,
        fog: effects.fog,
        ao: effects.ao,
        surfaceWGSL: options.surfaceWGSL ?? "",
      }),
    );
    attached = true;
    const reflections = scope.own(
      new Reflections(device, { memory, steps: 58, strength: options.strength ?? 0.54 }),
    );
    scope.defer(reflections.attach(view));
    const motion = scope.own(new MotionBlur(device, { memory, ...options.motion }));
    scope.defer(motion.attach(view));
    view.graph.select({ resolution: options.resolution ?? "native", fog: options.fog ?? "height" });
    let overrides: SkyOptions = {};
    let lamps: Optional<Light[]>;
    let skyStep = -1;
    function operations() {
      return [
        ...viewOperations(view, "stage"),
        ...environmentOperations(probe, "stage.probe"),
        ...skyOperations(sky, "stage.sky", (value) => {
          overrides = value;
          skyStep = -1;
          probe.invalidate();
          view.reset();
        }),
        ...reflectionOperations(reflections, "stage.reflections"),
        ...motionOperations(motion, "stage.motion"),
        ...lightOperations(grid, "stage.lights", (next) => {
          lamps = next;
          view.reset();
        }),
      ];
    }
    function render({ encoder, view: target, width, height }: GPUFrame, shot: Shot) {
      const { time, camera, lights, ...content } = shot;
      const step = Math.floor(time * 12);
      if (step !== skyStep || shot.resetHistory || !sky.inspect().valid) {
        const position: Vec3 = [
          camera.position[0],
          Math.max(0, camera.position[1]),
          camera.position[2],
        ];
        sky.update(encoder, weather(options.sky, overrides, position, step / 12));
        skyStep = step;
      }
      const lighting = sky.environment();
      probe.update(encoder, sky.texture(), Math.floor(time * 2));
      grid.setLights(lamps ?? lights ?? []);
      const environment = { ...lighting, ...shot.environment };
      if (
        overrides.sunIntensity !== undefined ||
        overrides.sunTint ||
        overrides.moonIntensity !== undefined
      ) {
        environment.sunColor = lighting.sunColor;
      }
      if (overrides.sunDirection || overrides.moonDirection)
        environment.sunDirection = lighting.sunDirection;
      view.render(encoder, target, { ...content, camera, time, width, height, environment });
    }
    return { view, operations, render, lights: grid, sky, probe, reflections, motion };
  });
}
export type Stage = ReturnType<typeof createStage>;
