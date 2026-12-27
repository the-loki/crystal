import { compileGraph, type Pass } from "@crystal/graph";
import { lightMatrix } from "./frame.ts";
import { cull, forward, lightTiles, type PassContext, shadows } from "./passes.ts";
import type { Pipelines } from "./pipeline.ts";
import type { RendererOptions, ShadowPass } from "./types.ts";
import type { Occlusion } from "./visibility/occlusion.ts";

function culling(occlusion?: Occlusion): Pass<PassContext>[] {
  if (!occlusion) return [{ name: "Cull", writes: ["visible"], run: (ctx) => cull(ctx, "all") }];
  return [
    { name: "Cull blockers", writes: ["blockers"], run: (ctx) => cull(ctx, "blockers") },
    {
      name: "Occluder depth",
      reads: ["blockers"],
      writes: ["opaqueDepth"],
      run: (ctx) => occlusion.draw(ctx.encoder, ctx.batches),
    },
    {
      name: "Depth pyramid",
      reads: ["opaqueDepth"],
      writes: ["farthestDepth"],
      run: (ctx) => occlusion.build(ctx.encoder),
    },
    {
      name: "Cull candidates",
      reads: ["farthestDepth", "blockers"],
      writes: ["visible"],
      run: (ctx) => cull(ctx, "test", occlusion),
    },
  ];
}

function compile(
  outputs: readonly string[],
  local: boolean,
  shadow?: ShadowPass,
  occlusion?: Occlusion,
) {
  const passes = culling(occlusion);
  passes.push({
    name: "Prepare draws",
    reads: occlusion ? ["visible", "farthestDepth"] : ["visible"],
    writes: ["draws"],
    run({ encoder, frame, batches }) {
      for (const batch of batches)
        batch.stream?.record(encoder, frame, batch.index, occlusion?.indirect);
    },
  });

  const reads = ["draws"];
  // Reserve the light lists before committing shadow cache changes.
  if (local) {
    reads.push("tiles");
    passes.push({ name: "Light tiles", writes: ["tiles"], run: lightTiles });
  }
  if (shadow) reads.push("sunDepth");
  passes.push(
    { name: "Shadow", reads: ["draws"], writes: ["sunDepth"], run: shadows },
    { name: "Forward", reads, writes: outputs, run: forward },
  );

  const receive = shadow?.receivers?.bind(shadow);
  if (receive) {
    passes.push({
      name: "Shadow receivers",
      reads: ["depth"],
      writes: ["shadowDemand"],
      run: ({ encoder, targets, frame, uniforms }) =>
        receive(encoder, {
          depth: targets.depth(),
          camera: frame.camera,
          light: lightMatrix(uniforms),
        }),
    });
  }
  return compileGraph(passes, { outputs: receive ? [...outputs, "shadowDemand"] : outputs });
}

export function createPlanSelector(options: RendererOptions, { shadow, occlusion }: Pipelines) {
  const outputs = ["color"];
  if (options.sampleDepth || options.motion || options.surfaceData) outputs.push("depth");
  if (options.surfaceData) outputs.push("indirect", "normalRoughness");
  if (options.motion) outputs.push("motion");
  const local = Boolean(options.lights);
  const build = (hierarchy?: Occlusion) => ({
    lit: compile(outputs, local, shadow, hierarchy),
    unshadowed: compile(outputs, local, undefined, hierarchy),
  });
  const standard = build();
  const hierarchical = occlusion && build(occlusion);

  return function select({ frame, batches, targets }: PassContext) {
    let plans = standard;
    if (occlusion && hierarchical) {
      const active =
        frame.occlusion !== false &&
        !frame.clipPlane &&
        batches.some((b) => b.occluder) &&
        batches.some((b) => !b.occluder);
      occlusion.prepare(targets.depth(), active);
      if (active) plans = hierarchical;
    }
    return frame.shadows === false ? plans.unshadowed : plans.lit;
  };
}
