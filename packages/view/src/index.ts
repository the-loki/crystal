import type { AmbientOcclusion, OcclusionOptions } from "@crystal/ao";
import type { Optional } from "@crystal/core";
import type { Fog, FogOptions } from "@crystal/fog";
import { onFrameAbort } from "@crystal/gpu";
import { type GraphSettings, RenderGraph } from "@crystal/graph";
import { type AutoExposureOptions, PostProcessor } from "@crystal/post";
import type { FilmGrade } from "@crystal/post/film";
import { type Frame, Renderer, type RendererOptions } from "@crystal/renderer";
import { passes, type Temporal, type ViewContext, type ViewFrame } from "./passes.ts";

export type { Temporal, ViewContext, ViewFrame } from "./passes.ts";
export interface SceneViewOptions extends Omit<RendererOptions, "motion"> {
  foreground?: boolean;
  initial?: GraphSettings;
  grade?: FilmGrade;
  fog?: Fog;
  ao?: AmbientOcclusion;
  temporal?: Temporal;
  exposure?: AutoExposureOptions;
}

function scale(mode: string) {
  if (mode === "performance") return 0.5;
  if (mode === "balanced") return 0.58;
  if (mode === "quality") return 2 / 3;
  return 1;
}
function choices({ fog, temporal, ao }: SceneViewOptions) {
  return {
    bloom: ["scene", "off"],
    exposure: ["manual", "auto"],
    ...(ao ? { ao: ["half", "full", "off"] } : {}),
    ...(fog ? { fog: ["distance", "height", "volume", "off"] } : {}),
    ...(temporal && "resolveTo" in temporal
      ? { resolution: ["quality", "balanced", "performance", "native"] }
      : {}),
  };
}

export class SceneView {
  readonly renderer: Renderer;
  readonly post: PostProcessor;
  readonly temporal: Optional<Temporal>;
  readonly foreground: boolean;
  readonly surfaceData: boolean;
  readonly fog: Optional<Fog>;
  readonly ao: Optional<AmbientOcclusion>;
  readonly graph: RenderGraph<ViewContext>;
  private readonly exposure: AutoExposureOptions;
  private readonly defaults: GraphSettings;
  private revision = 0;
  private time: Optional<number>;
  private overrides: Omit<FogOptions, "mode"> = {};
  private contacts: Omit<OcclusionOptions, "mode"> = {};
  private destroyed = false;

  constructor(device: GPUDevice, format: GPUTextureFormat, options: SceneViewOptions = {}) {
    const { memory, temporal, fog, ao, exposure, grade, initial, foreground, ...rendererOptions } =
      options;
    this.fog = fog;
    this.ao = ao;
    this.temporal = temporal;
    this.exposure = { ...exposure };
    this.foreground = !!foreground;
    this.surfaceData = !!(options.surfaceData || ao);
    const sampled = !!(foreground || fog || temporal || options.sampleDepth || this.surfaceData);
    this.post = new PostProcessor(device, format, {
      hdr: true,
      ...(memory && { memory }),
      ...(grade && { grade }),
    });
    try {
      this.renderer = new Renderer(device, this.post.sceneFormat, {
        ...rendererOptions,
        surfaceData: this.surfaceData,
        ...(memory ? { memory } : {}),
        motion: !!temporal,
        sampleDepth: sampled,
      });
    } catch (error) {
      this.post.destroy();
      throw error;
    }
    try {
      this.graph = new RenderGraph<ViewContext>(
        { outputs: ["screen"], choices: choices(options) },
        (settings) => passes(this, settings, sampled),
      );
      if (initial) this.graph.select(initial);
      this.defaults = this.graph.selection;
    } catch (error) {
      this.renderer.destroy();
      this.post.destroy();
      throw error;
    }
  }

  size(width: number, height: number) {
    const factor = scale(this.graph.selection.resolution);
    return {
      width: Math.max(1, Math.round(width * factor)),
      height: Math.max(1, Math.round(height * factor)),
    };
  }

  overrideFog(options: FogOptions) {
    if (!this.fog || this.destroyed) throw Error("This view has no active fog module");
    const { mode, ...rest } = options;
    const fog = mode ?? (Object.keys(rest).length ? this.graph.selection.fog : this.defaults.fog);
    this.graph.select({ fog });
    this.overrides = structuredClone(rest);
    this.reset();
  }

  overrideAO(options: OcclusionOptions) {
    if (!this.ao || this.destroyed) throw Error("This view has no ambient occlusion");
    const { mode, ...rest } = options;
    const ao = mode ?? (Object.keys(rest).length ? this.graph.selection.ao : this.defaults.ao);
    this.graph.select({ ao });
    this.contacts = { ...rest };
    this.reset();
  }

  reset() {
    this.temporal?.reset();
    if (this.post.exposureStatus().enabled) this.post.resetExposure();
    this.time = undefined;
  }

  private readonly abort = () => {
    this.revision = 0;
    this.time = undefined;
  };

  private context(
    encoder: GPUCommandEncoder,
    target: GPUTextureView,
    input: ViewFrame,
  ): ViewContext {
    const { width, height } = this.size(input.width, input.height);
    const { temporal, graph, post } = this;
    const output: ViewFrame = { ...input, fog: { ...input.fog, ...this.overrides } };
    if (this.ao) output.ao = { ...input.ao, ...this.contacts };
    const reset = !!input.resetHistory || this.revision !== graph.revision;
    const dt =
      this.time === undefined || input.time === undefined
        ? 1 / 60
        : Math.max(0, input.time - this.time);
    const scene: Frame = { ...input, width, height };
    delete scene.resetHistory;
    if (this.surfaceData || this.foreground) scene.msaa = false;
    if (graph.selection.fog && graph.selection.fog !== "distance")
      scene.environment = { ...input.environment, fogDensity: 0 };
    const color = post.source(input.width, input.height);
    const display = post.sourceTexture();
    if (temporal) {
      scene.jitter = temporal.jitter(width, height, input.width, input.height);
      scene.resetHistory = reset;
      scene.msaa = false;
    }
    const base = { encoder, target, output, scene, display, dt, reset };
    if (temporal && "resolveTo" in temporal)
      return { ...base, color: temporal.source(width, height), hdr: temporal.sourceTexture() };
    return { ...base, color, hdr: display };
  }

  render(encoder: GPUCommandEncoder, target: GPUTextureView, frame: ViewFrame) {
    if (this.destroyed) throw Error("View was destroyed");
    const { graph, post } = this;
    const auto = graph.selection.exposure === "auto";
    if (post.exposureStatus().enabled !== auto) post.autoExposure(auto ? this.exposure : false);
    const ctx = this.context(encoder, target, frame);
    onFrameAbort(encoder, this.abort);
    graph.run(ctx);
    this.revision = graph.revision;
    this.time = frame.time;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.temporal?.destroy();
    this.fog?.destroy();
    this.ao?.destroy();
    this.renderer.destroy();
    this.post.destroy();
  }
}
