import type { AmbientOcclusion, OcclusionOptions } from "@crystal/ao";
import type { Optional } from "@crystal/core";
import type { Fog, FogOptions } from "@crystal/fog";
import type { GraphSettings, Pass } from "@crystal/graph";
import type { PostOptions, PostProcessor } from "@crystal/post";
import type { Frame, Renderer } from "@crystal/renderer";
import type { TemporalAA, TemporalUpscaler } from "@crystal/taa";

export type Temporal = TemporalAA | TemporalUpscaler;
export interface ViewFrame extends Omit<Frame, "jitter"> {
  post?: PostOptions;
  ao?: Omit<OcclusionOptions, "mode">;
  fog?: Omit<FogOptions, "mode">;
  reactive?: GPUTexture;
}

export interface ViewContext {
  readonly encoder: GPUCommandEncoder;
  readonly target: GPUTextureView;
  readonly output: ViewFrame;
  readonly scene: Frame;
  readonly hdr: GPUTexture;
  readonly color: GPUTextureView;
  readonly display: GPUTexture;
  drawForeground?: Optional<() => void>;
  readonly dt: number;
  readonly reset: boolean;
}

interface Modules {
  readonly renderer: Renderer;
  readonly foreground: boolean;
  readonly post: PostProcessor;
  readonly temporal: Optional<Temporal>;
  readonly surfaceData: boolean;
  readonly fog: Optional<Fog>;
  readonly ao: Optional<AmbientOcclusion>;
}

function resolve(renderer: Renderer, temporal: Temporal, color: string): Pass<ViewContext> {
  return {
    name: "resolveTo" in temporal ? "TSR" : "TemporalAA",
    reads: [color, "depth", "motion"],
    writes: ["resolved"],
    run: ({ encoder, hdr, display, output: { reactive } }) => {
      const inputs = renderer.temporalInputs();
      if ("resolveTo" in temporal)
        temporal.resolveTo(encoder, hdr, inputs, display, reactive ? { reactive } : {});
      else temporal.resolve(encoder, hdr, inputs);
    },
  };
}

export function passes(
  modules: Modules,
  settings: GraphSettings,
  sampled: boolean,
): Pass<ViewContext>[] {
  const { renderer, fog, ao, temporal, post } = modules;
  const outputs = ["hdr"];
  if (sampled) outputs.push("depth");
  if (modules.surfaceData) outputs.push("indirect", "normalRoughness");
  if (temporal) outputs.push("motion");
  const mode = settings.fog;
  const contacts = settings.ao;
  const items: Pass<ViewContext>[] = [
    {
      name: "Forward",
      writes: outputs,
      run: (ctx) => {
        const { encoder, color, scene } = ctx;
        if (modules.foreground) ctx.drawForeground = renderer.renderLayers(encoder, color, scene);
        else renderer.render(encoder, color, scene);
        if (contacts === "off") ao?.disable();
        if (mode !== "height" && mode !== "volume") fog?.disable();
      },
    },
  ];
  let color = "hdr";
  if (ao && (contacts === "half" || contacts === "full")) {
    items.push({
      name: "Ambient occlusion",
      reads: [color, "depth", "indirect", "normalRoughness"],
      writes: ["occluded"],
      run: ({ encoder, hdr, output }) =>
        ao.render(encoder, hdr, renderer.screenInputs(), { ...output.ao, mode: contacts }),
    });
    color = "occluded";
  }
  if (fog && (mode === "height" || mode === "volume")) {
    items.push({
      name: mode === "height" ? "Height fog" : "Volumetric fog",
      reads: [color, "depth"],
      writes: ["fogged"],
      run: ({ encoder, hdr, output }) =>
        fog.render(encoder, hdr, renderer.screenInputs(), {
          time: output.time ?? 0,
          ...output.fog,
          mode,
        }),
    });
    color = "fogged";
  }
  if (modules.foreground) {
    items.push({
      name: "Foreground",
      reads: [color, "depth"],
      writes: ["foreground"],
      run: (ctx) => ctx.drawForeground?.(),
    });
    color = "foreground";
  }
  if (temporal) {
    items.push(resolve(renderer, temporal, color));
    color = "resolved";
  }
  items.push({
    name: "Grade",
    reads: [color],
    writes: ["screen"],
    run: ({ encoder, target, output, dt, reset }) => {
      const options = settings.bloom === "off" ? { ...output.post, bloom: 0 } : output.post;
      post.render(encoder, target, options, {
        dt,
        reset,
        preExposure: output.environment?.exposure ?? 1,
      });
    },
  });
  return items;
}
