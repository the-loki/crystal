import type { Optional } from "@crystal/core";
import { timedPass } from "@crystal/graph";
import type { TemporalInputs } from "@crystal/renderer";
import { type Memory, textureBytes } from "@crystal/resources";
import { copy, vertex } from "./shaders.ts";

const hdr = "rgba16float";
const depth = "r32float";
type Programs = ReturnType<typeof programs>;
type Slot = ReturnType<typeof slot>;

export function programs(device: GPUDevice, label: "TAA" | "TSR", shader: string, bytes: number) {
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
  const restore = label === "TAA" ? pipeline("TAA restore", copy, [hdr]) : undefined;
  const accumulate = restore
    ? pipeline("TAA accumulate", shader, [hdr, depth])
    : pipeline("TSR reconstruct", shader, [hdr, depth, hdr]);
  const parameters = device.createBuffer({
    label: label === "TAA" ? "TAA exposure ratio" : "TSR parameters",
    size: bytes,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  return { label, accumulate, restore, parameters };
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
  target: GPUTexture,
  reactive?: GPUTexture,
) {
  const scene = color.createView();
  const inputs = [scene, depth.createView(), motion.createView()];
  const output = [attachment(target === color ? scene : target.createView())];
  const extra = gpu.restore ? [] : [reactive?.createView() ?? scene];
  const groups = slots.map(({ view, zView, outputs }) => ({
    sample: bind(device, gpu.accumulate, [
      ...inputs,
      view,
      zView,
      { buffer: gpu.parameters },
      ...extra,
    ]),
    restore: gpu.restore ? bind(device, gpu.restore, [view]) : undefined,
    attachments: gpu.restore ? outputs : [...outputs, ...output],
  }));
  return { color, depth, motion, target, reactive, output, groups };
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
  const reservation = memory?.reserve(`${gpu.label} history`, { vram: bytes });
  const textures: GPUTexture[] = [];
  function destroy() {
    for (const texture of textures) texture.destroy();
    reservation?.release(textures.length ? device.queue.onSubmittedWorkDone() : undefined);
    textures.length = 0;
  }
  function make(format: GPUTextureFormat) {
    const texture = device.createTexture({
      label: `${gpu.label} ${format} history`,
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
    function record(
      encoder: GPUCommandEncoder,
      color: GPUTexture,
      inputs: TemporalInputs,
      target: GPUTexture,
      reactive?: GPUTexture,
    ) {
      if (
        cached?.color !== color ||
        cached.depth !== inputs.depth ||
        cached.motion !== inputs.motion ||
        cached.target !== target ||
        cached.reactive !== reactive
      )
        cached = bindings(device, gpu, slots, color, inputs, target, reactive);
      const next = 1 - current;
      const { attachments, restore } = cached.groups[next];
      draw(encoder, gpu.accumulate, cached.groups[current].sample, attachments);
      if (gpu.restore && restore) draw(encoder, gpu.restore, restore, cached.output);
      current = next;
    }
    return { width, height, bytes, destroy, record, latest: () => slots[current] };
  } catch (error) {
    destroy();
    throw error;
  }
}
