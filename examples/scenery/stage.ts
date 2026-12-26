import type { Optional } from "@crystal/core";
import { EnvironmentProbe } from "@crystal/environment";
import { environmentOperations, localReflectionOperations } from "@crystal/environment/agent";
import type { LocalReflections } from "@crystal/environment/local";
import type { GPUFrame, Surface } from "@crystal/gpu";
import { ForwardPlus, type Light } from "@crystal/lights";
import { lightOperations } from "@crystal/lights/agent";
import { MotionBlur, type MotionOptions } from "@crystal/motion";
import { motionOperations } from "@crystal/motion/agent";
import { FilmGrade, type FilmOptions } from "@crystal/post/film";
import { Reflections } from "@crystal/reflections";
import { reflectionOperations } from "@crystal/reflections/agent";
import type { Batch, Irradiance, Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { Atmosphere, type SkyOptions } from "@crystal/sky";
import { skyOperations } from "@crystal/sky/agent";
import type { ViewFrame } from "@crystal/view";
import { viewOperations } from "@crystal/view/agent";
import { createStandardView, type Resolution } from "@crystal/view/standard";

export type { Resolution };

interface StageOptions {
  foreground?: boolean;
  motion?: MotionOptions;
  sky: SkyOptions;
  irradiance?: Irradiance;
  grade?: FilmOptions;
  panorama?: number;
  surfaceWGSL?: string;
  indirect?: number;
  local?: (probe: EnvironmentProbe) => LocalReflections;
  strength?: number;
  shadowSize?: number;
  resolution?: Resolution;
  fog?: "height" | "volume" | "off";
}
interface Shot extends Omit<ViewFrame, "width" | "height" | "time"> {
  time: number;
  lights?: readonly Light[];
  reflection?: {
    position: Vec3;
    threshold: number;
    staticRevision?: number;
    batches: readonly Batch[];
  };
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
    const local = options.local ? scope.own(options.local(probe)) : undefined;
    const grid = new ForwardPlus({ maxLights: 128, maxPerTile: 24 });
    const view = scope.own(
      createStandardView(device, format, {
        memory,
        foreground: !!options.foreground,
        lights: grid,
        sky,
        indirect: local ?? probe,
        ...(options.irradiance && { irradiance: options.irradiance }),
        ...(options.grade && { grade: new FilmGrade(options.grade) }),
        shadowSize: options.shadowSize ?? 4096,
        resolution: options.resolution ?? "native",
        fog: options.fog ?? "height",
        surfaceWGSL: options.surfaceWGSL ?? "",
      }),
    );
    const reflections = scope.own(
      new Reflections(device, { memory, steps: 58, strength: options.strength ?? 0.54 }),
    );
    scope.defer(reflections.attach(view));
    const motion = scope.own(new MotionBlur(device, { memory, ...options.motion }));
    scope.defer(motion.attach(view));
    let overrides: SkyOptions = {};
    let lamps: Optional<Light[]>;
    let skyStep = -1;
    function operations() {
      return [
        ...viewOperations(view, "stage"),
        ...environmentOperations(probe, "stage.probe"),
        ...(local ? localReflectionOperations(local, "stage.local") : []),
        ...skyOperations(sky, "stage.sky", (value) => {
          overrides = value;
          skyStep = -1;
          probe.invalidate();
          local?.invalidate();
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
      const { time, camera, lights, reflection, ...content } = shot;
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
      if (
        local &&
        reflection &&
        (shot.resetHistory || local.needsCapture(reflection.position, reflection.threshold))
      ) {
        local.capture(encoder, { ...reflection, lighting: environment });
      }
      view.render(encoder, target, { ...content, camera, time, width, height, environment });
    }
    return { view, operations, render, lights: grid, sky, probe, reflections, motion };
  });
}
export type Stage = ReturnType<typeof createStage>;
