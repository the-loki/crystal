import { timedPass } from "@crystal/graph";
import type { ScreenInputs } from "@crystal/renderer";
import type { ReflectionSize } from "./settings.ts";
import { blendSource, reduction, reflectSource } from "./shaders.ts";

export const byteSize = 176;

type Kernel = GPUComputePipeline | GPURenderPipeline;
function group(device: GPUDevice, pipeline: Kernel, ...resources: GPUBindingResource[]) {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: resources.map((resource, binding) => ({ resource, binding })),
  });
}
function dispatch(
  encoder: GPUCommandEncoder,
  pipeline: GPUComputePipeline,
  bindings: GPUBindGroup,
  w: number,
  h: number,
) {
  const pass = encoder.beginComputePass(timedPass(encoder, { label: pipeline.label }));
  try {
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8));
  } finally {
    pass.end();
  }
}
export function programs(device: GPUDevice) {
  function compute(label: string, code: string) {
    return device.createComputePipeline({
      label,
      layout: "auto",
      compute: { module: device.createShaderModule({ code, label }) },
    });
  }
  const level = compute("Reflection hierarchy", reduction(false));
  const start = compute("Reflection depth", reduction(true));
  const trace = compute("Screen rays", reflectSource);
  const module = device.createShaderModule({ code: blendSource, label: "Reflection resolve" });
  const blend = device.createRenderPipeline({
    label: "Reflection resolve",
    layout: "auto",
    vertex: { module, entryPoint: "tri" },
    fragment: {
      module,
      entryPoint: "blend",
      targets: [
        {
          format: "rgba16float",
          blend: {
            color: { srcFactor: "one", dstFactor: "one" },
            alpha: { srcFactor: "zero", dstFactor: "one" },
          },
        },
      ],
    },
  });
  const sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  return { level, start, trace, blend, sampler };
}

export type Programs = ReturnType<typeof programs>;
export function bindings(
  device: GPUDevice,
  program: Programs,
  params: GPUBuffer,
  inputs: ScreenInputs,
  hdr: GPUTexture,
  hits: GPUTexture,
  pyramid: GPUTexture,
) {
  if (!inputs.normalRoughness || !inputs.indirect)
    throw Error("Enable surface data to trace reflections");
  const mips = Array.from({ length: pyramid.mipLevelCount }, (_, baseMipLevel) =>
    pyramid.createView({ baseMipLevel, mipLevelCount: 1 }),
  );
  const depth = inputs.depth.createView();
  const stages = mips.map((view, i) => {
    const pipeline = i ? program.level : program.start;
    const bindings = i
      ? group(device, pipeline, mips[i - 1], view)
      : group(device, pipeline, depth, view, { buffer: params });
    return (encoder: GPUCommandEncoder) =>
      dispatch(encoder, pipeline, bindings, pyramid.width >> i, pyramid.height >> i);
  });
  const scene = hdr.createView();
  const hit = hits.createView();
  const material = inputs.normalRoughness.createView();
  const trace = group(
    device,
    program.trace,
    { buffer: params },
    depth,
    material,
    pyramid.createView(),
    scene,
    inputs.indirect.createView(),
    hit,
    program.sampler,
  );
  const blend = group(device, program.blend, { buffer: params }, depth, material, hit);
  function record(encoder: GPUCommandEncoder) {
    for (const stage of stages) stage(encoder);
    dispatch(encoder, program.trace, trace, hits.width, hits.height);
    const pass = encoder.beginRenderPass(
      timedPass(encoder, {
        label: program.blend.label,
        colorAttachments: [{ view: scene, loadOp: "load", storeOp: "store" }],
      }),
    );
    try {
      pass.setPipeline(program.blend);
      pass.setBindGroup(0, blend);
      pass.draw(3);
    } finally {
      pass.end();
    }
  }
  const { normalRoughness, indirect, depth: original } = inputs;
  const matches = (frame: ScreenInputs, texture: GPUTexture) =>
    texture === hdr &&
    original === frame.depth &&
    normalRoughness === frame.normalRoughness &&
    indirect === frame.indirect;
  return { record, matches };
}

export function textures(device: GPUDevice, config: ReflectionSize) {
  const { paddedWidth, paddedHeight, width, height, levels } = config;
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING;
  const hits = device.createTexture({
    label: "Reflection contribution",
    size: [width, height],
    format: "rgba16float",
    usage: usage | GPUTextureUsage.COPY_SRC,
  });
  try {
    const pyramid = device.createTexture({
      label: "Reflection depth",
      size: [paddedWidth, paddedHeight],
      mipLevelCount: levels,
      format: "r32float",
      usage,
    });
    return { hits, pyramid };
  } catch (error) {
    hits.destroy();
    throw error;
  }
}
