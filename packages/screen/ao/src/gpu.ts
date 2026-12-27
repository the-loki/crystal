import type { Optional } from "@crystal/core";
import { timedPass } from "@crystal/graph";
import { type Memory, textureBytes } from "@crystal/resources";
import type { inputs } from "./frame.ts";
import { composite, horizons } from "./shaders.ts";

type Sources = ReturnType<typeof inputs>;
export function programs(device: GPUDevice) {
  const main = "AO horizons",
    blend = "AO composite";
  const estimate = device.createShaderModule({ label: main, code: horizons });
  const apply = device.createShaderModule({ label: blend, code: composite });
  return {
    estimate: device.createRenderPipeline({
      label: main,
      layout: "auto",
      vertex: { module: estimate },
      fragment: { module: estimate, targets: [{ format: "r8unorm" }] },
    }),
    apply: device.createRenderPipeline({
      label: blend,
      layout: "auto",
      vertex: { module: apply },
      fragment: {
        module: apply,
        targets: [
          {
            format: "rgba16float",
            blend: {
              color: { operation: "reverse-subtract", srcFactor: "one", dstFactor: "one" },
              alpha: { srcFactor: "zero", dstFactor: "one" },
            },
          },
        ],
      },
    }),
  };
}
export type Programs = ReturnType<typeof programs>;

export function allocate(
  device: GPUDevice,
  memory: Optional<Memory>,
  size: { width: number; height: number },
) {
  const format = "r8unorm";
  const bytes = textureBytes({ ...size, format });
  const ticket = memory?.reserve("Ambient visibility", { vram: bytes });
  let field: Optional<GPUTexture>;
  function destroy() {
    field?.destroy();
    ticket?.release(field ? device.queue.onSubmittedWorkDone() : undefined);
  }
  try {
    field = device.createTexture({
      size,
      format,
      label: "Ambient visibility",
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC,
    });
    return { field, view: field.createView(), bytes, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}
export type Field = ReturnType<typeof allocate>;

function draw(
  encoder: GPUCommandEncoder,
  pipeline: GPURenderPipeline,
  group: GPUBindGroup,
  view: GPUTextureView,
  loadOp: GPULoadOp,
) {
  const pass = encoder.beginRenderPass(
    timedPass(encoder, {
      label: pipeline.label,
      colorAttachments: [{ view, loadOp, storeOp: "store" }],
    }),
  );
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, group);
  pass.draw(3);
  pass.end();
}

export function bind(
  device: GPUDevice,
  pipelines: Programs,
  params: GPUBuffer,
  field: Field,
  sources: Sources,
) {
  const { depth, normalRoughness, indirect } = sources;
  const shared = [{ buffer: params }, depth.createView(), normalRoughness.createView()];
  const estimate = device.createBindGroup({
    layout: pipelines.estimate.getBindGroupLayout(0),
    entries: shared.map((resource, binding) => ({ resource, binding })),
  });
  const apply = device.createBindGroup({
    layout: pipelines.apply.getBindGroupLayout(0),
    entries: [...shared, indirect.createView(), field.view].map((resource, binding) => ({
      resource,
      binding,
    })),
  });
  return {
    matches: (other: Sources) =>
      other.depth === depth &&
      other.normalRoughness === normalRoughness &&
      other.indirect === indirect,
    record(encoder: GPUCommandEncoder, target: GPUTextureView) {
      draw(encoder, pipelines.estimate, estimate, field.view, "clear");
      draw(encoder, pipelines.apply, apply, target, "load");
    },
  };
}

export async function sample(
  device: GPUDevice,
  memory: Optional<Memory>,
  field: GPUTexture,
  x: number,
  y: number,
) {
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= field.width ||
    y >= field.height
  )
    throw RangeError("AO sample is outside the visibility texture");
  const ticket = memory?.reserve("AO sample", { ram: 4, vram: 4 });
  let staging: Optional<GPUBuffer>;
  try {
    staging = device.createBuffer({
      size: 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture: field, origin: [x, y] }, { buffer: staging }, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    return { x, y, visibility: new Uint8Array(staging.getMappedRange())[0] / 255 };
  } finally {
    staging?.destroy();
    ticket?.release(staging ? device.queue.onSubmittedWorkDone() : undefined);
  }
}
