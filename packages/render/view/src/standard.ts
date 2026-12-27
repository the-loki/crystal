import { AmbientOcclusion } from "@crystal/ao";
import { Fog } from "@crystal/fog";
import { ResourceScope } from "@crystal/resources";
import { TemporalUpscaler } from "@crystal/taa";
import { SceneView, type SceneViewOptions, type Temporal } from "./index.ts";

type EffectContext = Pick<SceneViewOptions, "memory">;
type Factory<T> = (device: GPUDevice, options: EffectContext) => T;
export interface ViewEffects {
  readonly fog?: Factory<Fog>;
  readonly ao?: Factory<AmbientOcclusion>;
  readonly temporal?: Factory<Temporal>;
}

export type Resolution = "native" | "quality" | "balanced" | "performance";
export interface StandardViewOptions extends Omit<SceneViewOptions, keyof ViewEffects | "initial"> {
  resolution?: Resolution;
  fog?: "distance" | "height" | "volume" | "off";
  ao?: "half" | "full" | "off";
}

export const createFog: Factory<Fog> = (device, options) => new Fog(device, options);
export const createAmbientOcclusion: Factory<AmbientOcclusion> = (device, options) =>
  new AmbientOcclusion(device, options);
export const createTemporalUpscaler: Factory<TemporalUpscaler> = (device, options) =>
  new TemporalUpscaler(device, options);

export const standardEffects = /* @__PURE__ */ Object.freeze({
  fog: createFog,
  ao: createAmbientOcclusion,
  temporal: createTemporalUpscaler,
});

export function createView(
  device: GPUDevice,
  format: GPUTextureFormat,
  { effects, resolution, fog, ao, ...renderer }: StandardViewOptions & { effects: ViewEffects },
) {
  const context: EffectContext = renderer.memory ? { memory: renderer.memory } : {};
  // The new view owns the instances once its constructor succeeds.
  return ResourceScope.build((scope) => {
    const options: SceneViewOptions = { occlusion: true, ...renderer };
    if (effects.fog) options.fog = scope.own(effects.fog(device, context));
    if (effects.ao) options.ao = scope.own(effects.ao(device, context));
    if (effects.temporal) options.temporal = scope.own(effects.temporal(device, context));
    const upscale = options.temporal && "resolveTo" in options.temporal;
    options.initial = {
      ...(upscale || resolution !== undefined ? { resolution: resolution ?? "native" } : {}),
      ...(options.fog || fog !== undefined ? { fog: fog ?? "height" } : {}),
      ...(ao !== undefined ? { ao } : {}),
    };
    return { view: new SceneView(device, format, options) };
  }).view;
}

export function createStandardView(
  device: GPUDevice,
  format: GPUTextureFormat,
  options: StandardViewOptions = {},
) {
  return createView(device, format, { ...options, effects: standardEffects });
}
