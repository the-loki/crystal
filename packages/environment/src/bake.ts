import { timedPass } from "@crystal/graph";
import type { ProbeSize } from "./config.ts";
import { filter } from "./filter.ts";

export type Maps = { diffuse: GPUTexture; specular: GPUTexture; brdf: GPUTexture };

function storage(texture: GPUTexture, baseMipLevel = 0) {
  return texture.createView({ dimension: "2d-array", baseMipLevel, mipLevelCount: 1 });
}
export function cube(texture: GPUTexture, mipLevelCount = texture.mipLevelCount, baseMipLevel = 0) {
  return texture.createView({ dimension: "cube", mipLevelCount, baseMipLevel });
}

function dispatch(
  encoder: GPUCommandEncoder,
  pipeline: GPUComputePipeline,
  group: GPUBindGroup,
  width: number,
  faces: number,
) {
  const pass = encoder.beginComputePass(timedPass(encoder, { label: pipeline.label }));
  try {
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    const groups = Math.ceil(width / 8);
    pass.dispatchWorkgroups(groups, groups, faces);
  } finally {
    pass.end();
  }
}

export function convolution(device: GPUDevice, maps: Maps, { levels, samples }: ProbeSize) {
  const module = device.createShaderModule({ label: "Environment convolution", code: filter });
  const sampler = device.createSampler({
    addressModeU: "repeat",
    minFilter: "linear",
    magFilter: "linear",
    mipmapFilter: "linear",
  });
  function kernel(entryPoint: string, customSamples = false) {
    return device.createComputePipeline({
      label: `Environment ${entryPoint}`,
      layout: "auto",
      compute: { module, entryPoint, ...(customSamples ? { constants: { samples } } : {}) },
    });
  }
  const project = kernel("project");
  const brdf = kernel("brdf");
  const diffuse = kernel("diffuse", true);
  const shrink = kernel("shrink");
  const specular = kernel("specular", true);
  const target = storage(maps.specular);
  const coefficients = device.createBindGroup({
    layout: brdf.getBindGroupLayout(0),
    entries: [{ binding: 4, resource: maps.brdf.createView() }],
  });
  const schedule: ReturnType<typeof convolve>[] = [];
  const texture = maps.specular;
  for (let i = 1; i < levels; i++)
    schedule.push(convolve(device, sampler, shrink, cube(texture, 1, i - 1), texture, i));
  schedule.push(convolve(device, sampler, diffuse, cube(texture), maps.diffuse));
  // Replace the widest footprints first, limiting each sampled view to untouched levels.
  for (let i = levels - 1; i > 0; i--)
    schedule.push(convolve(device, sampler, specular, cube(texture, i), texture, i));
  return (encoder: GPUCommandEncoder, source: GPUTexture, first: boolean) => {
    if (first) dispatch(encoder, brdf, coefficients, maps.brdf.width, 1);
    const group = device.createBindGroup({
      layout: project.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: target },
        { binding: 1, resource: sampler },
        { binding: 2, resource: source.createView({ dimension: "2d", mipLevelCount: 1 }) },
      ],
    });
    dispatch(encoder, project, group, texture.width, 6);
    for (const record of schedule) record(encoder);
  };
}

export function convolve(
  device: GPUDevice,
  sampler: GPUSampler,
  pipeline: GPUComputePipeline,
  source: GPUTextureView,
  dest: GPUTexture,
  mip = 0,
) {
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: storage(dest, mip) },
      { binding: 1, resource: sampler },
      { binding: 3, resource: source },
    ],
  });
  return (encoder: GPUCommandEncoder) => dispatch(encoder, pipeline, group, dest.width >> mip, 6);
}
