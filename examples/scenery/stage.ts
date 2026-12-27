import type { Optional } from "@crystal/core";
import { EnvironmentProbe } from "@crystal/environment";
import { environmentOperations, localReflectionOperations } from "@crystal/environment/agent";
import type { LocalReflections } from "@crystal/environment/local";
import type { GPUFrame, Surface } from "@crystal/gpu";
import { ForwardPlus, type Light } from "@crystal/lights";
import { lightOperations } from "@crystal/lights/agent";
import { FilmGrade, type FilmOptions } from "@crystal/post/film";
import type { Batch, Irradiance, RendererOptions, Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { Atmosphere, type SkyLayer, type SkyOptions } from "@crystal/sky";
import { skyOperations } from "@crystal/sky/agent";
import type { CloudShadows } from "@crystal/sky/shadows";
import type { ViewFrame } from "@crystal/view";
import { viewOperations } from "@crystal/view/agent";
import { MotionBlur, type MotionOptions } from "@crystal/view/motion";
import { motionOperations } from "@crystal/view/motion/agent";
import { Reflections } from "@crystal/view/reflections";
import { reflectionOperations } from "@crystal/view/reflections/agent";
import { createStandardView, type Resolution } from "@crystal/view/standard";

export type { Resolution };

interface StageOptions extends Pick<RendererOptions, "shadow" | "material" | "surfaceWGSL"> {
  foreground?: boolean;
  motion?: MotionOptions;
  sky: SkyOptions;
  skyHz?: number;
  layer?: SkyLayer;
  cloudShadows?: (sky: Atmosphere) => CloudShadows;
  irradiance?: Irradiance;
  grade?: FilmOptions;
  panorama?: number;
  indirect?: number;
  local?: (probe: EnvironmentProbe) => LocalReflections;
  strength?: number;
  shadowSize?: number;
  resolution?: Resolution;
  fog?: "height" | "volume" | "off";
}
interface Shot extends Omit<ViewFrame, "width" | "height" | "time"> {
  time: number;
  sky?: SkyOptions;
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
  const hz = options.skyHz ?? 12;
  if (!Number.isFinite(hz) || hz <= 0) throw RangeError("Invalid sky update frequency");
  return ResourceScope.build((scope) => {
    const sky = scope.own(
      new Atmosphere(device, {
        width: options.panorama ?? 2048,
        memory,
        ...(options.layer && { layer: options.layer }),
      }),
    );
    const probe = scope.own(new EnvironmentProbe(device, { memory, size: 128, samples: 96 }));
    probe.configure({ intensity: options.indirect ?? 1 });
    const local = options.local ? scope.own(options.local(probe)) : undefined;
    const cloudShadows = options.cloudShadows ? scope.own(options.cloudShadows(sky)) : undefined;
    const grid = new ForwardPlus({ maxLights: 128, maxPerTile: 24 });
    const view = scope.own(
      createStandardView(device, format, {
        memory,
        foreground: !!options.foreground,
        lights: grid,
        sky,
        indirect: local ?? probe,
        ...(options.irradiance && { irradiance: options.irradiance }),
        ...(options.shadow && { shadow: options.shadow }),
        ...(cloudShadows && { sunFilter: cloudShadows }),
        ...(options.material && { material: options.material }),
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
    let coverage = 0;
    function invalidateSky() {
      skyStep = -1;
      probe.invalidate();
      local?.invalidate();
      view.reset();
    }
    function operations() {
      return [
        ...viewOperations(view, "stage"),
        ...environmentOperations(probe, "stage.probe"),
        ...(local ? localReflectionOperations(local, "stage.local") : []),
        ...skyOperations(sky, "stage.sky", (value) => {
          overrides = value;
          invalidateSky();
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
      const { time, camera, lights, reflection, sky: conditions, ...content } = shot;
      const step = Math.floor(time * hz + 1e-6);
      if (step !== skyStep || shot.resetHistory || !sky.inspect().valid) {
        const position: Vec3 = [
          camera.position[0],
          Math.max(0, camera.position[1]),
          camera.position[2],
        ];
        sky.update(encoder, weather(conditions ?? options.sky, overrides, position, step / hz));
        const next = sky.inspect().obscuration;
        if (shot.resetHistory || next !== coverage) {
          probe.invalidate();
          local?.invalidate();
        }
        coverage = next;
        skyStep = step;
      }
      const lighting = sky.environment();
      if (content.fog && !content.fog.color) {
        content.fog = { ...content.fog, color: lighting.fogColor };
      } else if (coverage && content.fog?.color) {
        const [r, g, b] = content.fog.color;
        const t = 1 - coverage;
        content.fog = {
          ...content.fog,
          color: [r * (0.012 + 0.988 * t), g * (0.021 + 0.979 * t), b * (0.046 + 0.954 * t)],
        };
      }
      cloudShadows?.update(encoder);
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
    return {
      view,
      operations,
      invalidateSky,
      render,
      cloudShadows,
      lights: grid,
      sky,
      probe,
      local,
      reflections,
      motion,
    };
  });
}
export type Stage = ReturnType<typeof createStage>;
