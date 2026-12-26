import type { Optional } from "@crystal/core";
import { timedPass } from "@crystal/graph";
import type { TemporalInputs } from "@crystal/renderer";
import { type Memory, textureBytes } from "@crystal/resources";
import { copy, resolve, vertex } from "./shaders.ts";

const hdr = "rgba16float";
const depth = "r32float";
type Programs = ReturnType<typeof programs>;
type Slot = ReturnType<typeof slot>;

export function programs(device: GPUDevice) {
  const triangle = { module: device.createShaderModule({ code: vertex }) };
  function pipeline(label: string, code: string, formats: GPUTextureFormat[]) {
    return device.createRenderPipeline({
      label,
      layout: "auto",
      vertex: triangle,
      fragment: {
        module: device.createShaderModule({ label, code }),
        targets: formats.map((format) => ({ format })),
      },
    });
  }
  const accumulate = pipeline("TAA accumulate", resolve, [hdr, depth]);
  const restore = pipeline("TAA restore", copy, [hdr]);
  const ratio = device.createBuffer({
    label: "TAA exposure ratio",
    size: 4,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  return { accumulate, restore, ratio };
}

function attachment(view: GPUTextureView): GPURenderPassColorAttachment {
  return { view, loadOp: "clear", storeOp: "store" };
}

function slot(make: (format: GPUTextureFormat) => GPUTexture) {
  const color = make(hdr);
  const z = make(depth);
  const view = color.createView();
  const zView = z.createView();
  return { color, depth: z, view, zView, outputs: [attachment(view), attachment(zView)] };
}

function bind(device: GPUDevice, pipeline: GPURenderPipeline, resources: GPUBindingResource[]) {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: resources.map((resource, binding) => ({ binding, resource })),
  });
}

function draw(
  encoder: GPUCommandEncoder,
  pipeline: GPURenderPipeline,
  group: GPUBindGroup,
  colorAttachments: GPURenderPassColorAttachment[],
) {
  const pass = encoder.beginRenderPass(
    timedPass(encoder, { label: pipeline.label, colorAttachments }),
  );
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, group);
  pass.draw(3);
  pass.end();
}

function bindings(
  device: GPUDevice,
  gpu: Programs,
  slots: Slot[],
  color: GPUTexture,
  { depth, motion }: TemporalInputs,
) {
  const scene = color.createView();
  const inputs = [scene, depth.createView(), motion.createView()];
  const output = [attachment(scene)];
  const groups = slots.map(({ view, zView }) => ({
    sample: bind(device, gpu.accumulate, [...inputs, view, zView, { buffer: gpu.ratio }]),
    restore: bind(device, gpu.restore, [view]),
  }));
  return { color, depth, motion, output, groups };
}

export function history(
  device: GPUDevice,
  gpu: Programs,
  memory: Optional<Memory>,
  { width, height }: GPUTexture,
) {
  const bytes =
    2 *
    (textureBytes({ width, height, format: hdr }) + textureBytes({ width, height, format: depth }));
  const reservation = memory?.reserve("TAA history", { vram: bytes });
  const textures: GPUTexture[] = [];
  function destroy() {
    for (const texture of textures) texture.destroy();
    reservation?.release(textures.length ? device.queue.onSubmittedWorkDone() : undefined);
    textures.length = 0;
  }
  function make(format: GPUTextureFormat) {
    const texture = device.createTexture({
      label: `TAA ${format} history`,
      format,
      size: [width, height],
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.COPY_SRC,
    });
    textures.push(texture);
    return texture;
  }
  try {
    const slots = [slot(make), slot(make)];
    let current = 0;
    let cached: Optional<ReturnType<typeof bindings>>;
    function record(encoder: GPUCommandEncoder, color: GPUTexture, inputs: TemporalInputs) {
      if (
        cached?.color !== color ||
        cached.depth !== inputs.depth ||
        cached.motion !== inputs.motion
      )
        cached = bindings(device, gpu, slots, color, inputs);
      const next = 1 - current;
      draw(encoder, gpu.accumulate, cached.groups[current].sample, slots[next].outputs);
      draw(encoder, gpu.restore, cached.groups[next].restore, cached.output);
      current = next;
    }
    return { width, height, bytes, destroy, record, latest: () => slots[current] };
  } catch (error) {
    destroy();
    throw error;
  }
}
