import type { Optional } from "@crystal/core";
import { timedPass } from "@crystal/graph";
import { type DrawBatch, drawStride } from "./draw/batch.ts";
import { indirect } from "./draw/indirect.ts";
import { Geometry } from "./draw/mesh.ts";
import { lightMatrix } from "./frame.ts";
import { MappedMaterial } from "./materials/material.ts";
import type { Pipelines } from "./pipeline.ts";
import type { Targets } from "./targets.ts";
import type { Frame } from "./types.ts";
import type { Occlusion } from "./visibility/occlusion.ts";
import { stripSize } from "./visibility/ordered.ts";

export interface PassContext {
  separate: boolean;
  foreground: boolean;
  frame: Frame;
  encoder: GPUCommandEncoder;
  attachments: GPURenderPassDescriptor;
  batches: readonly DrawBatch[];
  uniforms: Float32Array;
  programs: Pipelines;
  targets: Targets;
}

export function cull(
  { encoder, batches, programs }: PassContext,
  phase: "all" | "blockers" | "test",
  occlusion?: Occlusion,
) {
  if (phase !== "test")
    for (const batch of batches) {
      encoder.clearBuffer(batch.draw, 4, 4);
      encoder.clearBuffer(batch.draw, drawStride + 4, 4);
      if (phase === "blockers") encoder.clearBuffer(batch.draw, drawStride * 2, 4);
    }
  const pass = encoder.beginComputePass({ label: `Cull ${phase}` });
  if (occlusion) occlusion.bind(pass);
  else pass.setPipeline(programs.cull);
  for (const batch of batches) {
    if (phase !== "all" && batch.occluder !== (phase === "blockers")) continue;
    pass.setBindGroup(0, batch.compute);
    pass.dispatchWorkgroups(batch.cullGroups);
  }
  if (phase !== "blockers") {
    let expanding = false;
    for (const batch of batches) {
      if (!batch.needsExpansion) continue;
      if (!expanding) pass.setPipeline(programs.expand());
      expanding = true;
      pass.setBindGroup(0, batch.compute);
      pass.dispatchWorkgroups(Math.ceil(batch.count / stripSize));
    }
  }
  pass.end();
}

export function shadows({ encoder, batches, programs, frame, uniforms }: PassContext) {
  const casters = frame.batches.filter((batch) => batch.castShadow !== false && !batch.transparent);
  programs.shadow.record({
    light: lightMatrix(uniforms),
    camera: frame.camera.position,
    batches: casters,
    bounds(mesh) {
      if (!(mesh instanceof Geometry) && !indirect(mesh)) throw Error("Unknown shadow mesh");
      return mesh.bounds;
    },
    draw(view, project, offset, include) {
      const pass = encoder.beginRenderPass({
        label: "Sun depth",
        colorAttachments: [],
        depthStencilAttachment: {
          view,
          depthLoadOp: "clear",
          depthClearValue: 0,
          depthStoreOp: "store",
        },
      });
      try {
        let previous: Optional<GPURenderPipeline>;
        if (project) pass.setBindGroup(1, project, offset === undefined ? [] : [offset]);
        for (const batch of batches) {
          const source = frame.batches[batch.index];
          if (source.castShadow === false || source.transparent || (include && !include(source)))
            continue;
          const { pbr, lightmap, albedoMap } = source;
          const pipeline = batch.surfaces
            .variant(Boolean(pbr?.masked), Boolean(batch.mesh.extra))
            .caster();
          if (previous !== pipeline) pass.setPipeline(pipeline);
          previous = pipeline;
          if (pbr?.masked) pass.setBindGroup(2, programs.maps.get(lightmap, albedoMap, pbr));
          batch.encode(pass, true);
        }
      } finally {
        pass.end();
      }
    },
  });
}

function forwardMeshes(
  context: PassContext,
  pass: GPURenderPassEncoder,
  count: number,
  layer: boolean | "foreground",
) {
  const { batches, programs, frame, separate } = context;
  let previous: Optional<GPURenderPipeline>;
  pass.setBindGroup(1, programs.shadow.group);
  for (const batch of batches) {
    const source = frame.batches[batch.index];
    if (source.shadowOnly) continue;
    const target =
      separate && source.transparent === "foreground" ? "foreground" : Boolean(source.transparent);
    if (target !== layer) {
      if (target === "foreground") context.foreground = true;
      continue;
    }
    const { lightmap, albedoMap, materialGroup, pbr } = source;
    const program =
      pbr instanceof MappedMaterial && source.surface === "custom"
        ? pbr.bindings.surfaceWGSL
        : undefined;
    const variant = batch.surfaces.variant(!!pbr, Boolean(batch.mesh.extra), program);
    const pipeline = variant.forward(count, Boolean(layer));
    if (previous !== pipeline) pass.setPipeline(pipeline);
    previous = pipeline;
    if (programs.material) pass.setBindGroup(3, materialGroup ?? programs.material.group);
    pass.setBindGroup(2, programs.maps.get(lightmap, albedoMap, pbr));
    batch.encode(pass);
  }
}

export function forward(context: PassContext) {
  const { encoder, attachments, programs, frame } = context;
  const pass = encoder.beginRenderPass(timedPass(encoder, attachments));
  try {
    const mode = programs.shaders(frame.msaa);
    forwardMeshes(context, pass, mode.count, false);
    pass.setPipeline(mode.background);
    pass.setBindGroup(0, mode.environment);
    pass.draw(3);
    forwardMeshes(context, pass, mode.count, true);
    if (!context.foreground) frame.overlay?.(pass, frame);
  } finally {
    pass.end();
  }
}

export function drawForeground(context: PassContext) {
  const { encoder, attachments, frame } = context;
  const colors = Array.from(attachments.colorAttachments, (attachment) =>
    attachment ? { ...attachment, loadOp: "load" as const } : null,
  );
  const depth = attachments.depthStencilAttachment;
  if (!depth) throw Error("Missing foreground depth");
  const pass = encoder.beginRenderPass(
    timedPass(encoder, {
      label: "Foreground",
      colorAttachments: colors,
      depthStencilAttachment: { ...depth, depthLoadOp: "load" },
    }),
  );
  try {
    forwardMeshes(context, pass, 1, "foreground");
    frame.overlay?.(pass, frame);
  } finally {
    pass.end();
  }
}

export function lightTiles({ encoder, frame, programs }: PassContext) {
  const { lights, maps } = programs;
  if (lights) maps.update(lights.record(encoder, frame));
}
