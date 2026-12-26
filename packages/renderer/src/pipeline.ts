import type { Allocation } from "./allocation.ts";
import { Occlusion } from "./occlusion.ts";
import { cullSource, meshSource, skySource } from "./shaders.ts";
import type { LightPass, RendererOptions, ShadowPass } from "./types.ts";

const vertexLayout: GPUVertexBufferLayout = {
  arrayStride: 48,
  attributes: [
    { shaderLocation: 0, offset: 0, format: "float32x3" },
    { shaderLocation: 1, offset: 12, format: "float32x3" },
    { shaderLocation: 2, offset: 24, format: "float32x2" },
    { shaderLocation: 3, offset: 32, format: "float32x4" },
  ],
};

function computeLayout(device: GPUDevice) {
  const types: GPUBufferBindingType[] = [
    "uniform",
    "read-only-storage",
    "storage",
    "storage",
    "uniform",
  ];
  return device.createBindGroupLayout({
    entries: types.map((type, binding) => ({
      binding,
      buffer: { type },
      visibility: GPUShaderStage.COMPUTE,
    })),
  });
}

function batchLayout(device: GPUDevice, motion: boolean) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  return device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: VERTEX, buffer: { type: "read-only-storage" } },
      { binding: 2, visibility: VERTEX, buffer: { type: "read-only-storage" } },
      ...(motion
        ? [{ binding: 3, visibility: VERTEX, buffer: { type: "read-only-storage" as const } }]
        : []),
    ],
  });
}

function shadowPass(allocation: Allocation, device: GPUDevice, shadowSize: number): ShadowPass {
  const texture = allocation.texture({
    label: "Sun depth",
    format: "depth32float",
    size: [shadowSize, shadowSize],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const view = texture.createView();
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "depth" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "comparison" } },
    ],
  });
  const sampler = device.createSampler({
    compare: "less-equal",
    minFilter: "linear",
    magFilter: "linear",
  });
  const entries = [
    { binding: 0, resource: view },
    { binding: 1, resource: sampler },
  ];
  const group = device.createBindGroup({ layout, entries });
  return {
    screen: {
      entries,
      wgsl: /* wgsl */ `
      @group(1) @binding(0) var sunDepth:texture_depth_2d;
      @group(1) @binding(1) var sunCompare:sampler_comparison;
      fn sunVisibility(uv:vec2f,z:f32)->f32 {
        return textureSampleCompareLevel(sunDepth,sunCompare,uv,z);
      }
    `,
    },
    layout,
    group,
    record(frame) {
      frame.draw(view);
    },
  };
}

function lightmaps(device: GPUDevice, allocation: Allocation, lights?: LightPass) {
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      ...(lights?.layout ?? []),
    ],
  });
  const sampler = device.createSampler({
    minFilter: "linear",
    magFilter: "linear",
    mipmapFilter: "linear",
  });
  const texture = allocation.texture({
    label: "No baked light",
    size: [1, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING,
  });
  const blank = texture.createView();
  const neutral = allocation.texture({
    label: "Neutral albedo",
    size: [1, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture({ texture: neutral }, new Uint8Array([255, 255, 255, 255]), {}, [1, 1]);
  const white = neutral.createView();
  let maps = new WeakMap<GPUTextureView, WeakMap<GPUTextureView, GPUBindGroup>>();
  let extras: readonly GPUBindGroupEntry[] = [];
  function update(entries: readonly GPUBindGroupEntry[]) {
    if (extras === entries) return;
    extras = entries;
    maps = new WeakMap();
  }
  function get(view = blank, albedo = white) {
    let cache = maps.get(view);
    if (!cache) {
      cache = new WeakMap();
      maps.set(view, cache);
    }
    let group = cache.get(albedo);
    if (!group) {
      group = device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: view },
          { binding: 1, resource: sampler },
          { binding: 2, resource: albedo },
          ...extras,
        ],
      });
      cache.set(view, group);
    }
    return group;
  }
  return { get, layout, update };
}

export function pipelines(
  allocation: Allocation,
  device: GPUDevice,
  format: GPUTextureFormat,
  uniform: GPUBuffer,
  shadowSize: number,
  {
    surfaceWGSL = "",
    skyWGSL,
    sky: provider,
    material,
    shadow: plugin,
    motion = false,
    occlusion: enabled = false,
    memory,
  }: RendererOptions,
  custom?: ShadowPass,
  lights?: LightPass,
) {
  const compute = computeLayout(device);
  const cull = device.createComputePipeline({
    label: "Frustum culling",
    layout: device.createPipelineLayout({ bindGroupLayouts: [compute] }),
    compute: { module: device.createShaderModule({ label: "Cull", code: cullSource() }) },
  });
  const mesh = device.createShaderModule({
    label: "Mesh",
    code: `${material?.code ?? ""}\n${meshSource(surfaceWGSL, plugin?.wgsl, lights?.wgsl, motion)}`,
  });
  const sky = device.createShaderModule({
    label: "Sky",
    code: skySource(skyWGSL, motion, provider?.wgsl),
  });
  const batch = batchLayout(device, motion);
  const vertex = { module: mesh, entryPoint: "forward", buffers: [vertexLayout] };
  const occlusion = enabled ? new Occlusion(device, memory, compute, batch, vertex) : undefined;
  const shadow = custom ?? shadowPass(allocation, device, shadowSize);
  const caster = device.createRenderPipeline({
    label: "Shadow casters",
    layout: device.createPipelineLayout({
      bindGroupLayouts: shadow.casterLayout ? [batch, shadow.casterLayout] : [batch],
    }),
    vertex: { module: mesh, entryPoint: "caster", buffers: [vertexLayout] },
    depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "less" },
  });

  const maps = lightmaps(device, allocation, lights);
  const layout = device.createPipelineLayout({
    bindGroupLayouts: [batch, shadow.layout, maps.layout, ...(material ? [material.layout] : [])],
  });
  const constants = {
    srgb: Number(format.endsWith("-srgb")),
    linearHDR: Number(format === "rgba16float"),
  };
  const targets: GPUColorTargetState[] = [{ format }];
  if (motion) targets.push({ format: "rg16float" });
  const depthFormat = motion ? "depth32float" : "depth24plus";
  function compile(count: number) {
    const forward = device.createRenderPipeline({
      label: "Forward",
      layout,
      multisample: { count },
      vertex,
      fragment: {
        module: mesh,
        entryPoint: "shade",
        targets,
        constants,
      },
      depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: "less" },
    });
    const background = device.createRenderPipeline({
      label: "Sky",
      layout: "auto",
      multisample: { count },
      vertex: { module: sky, entryPoint: "skyVertex" },
      fragment: {
        module: sky,
        entryPoint: "skyFragment",
        targets,
        constants,
      },
      depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: "less-equal" },
    });
    const environment = device.createBindGroup({
      layout: background.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniform } }, ...(provider?.entries ?? [])],
    });
    return { forward, background, environment };
  }
  const modes = new Map<number, ReturnType<typeof compile>>();
  function shaders(msaa = true) {
    provider?.check?.();
    const count = msaa ? 4 : 1;
    let mode = modes.get(count);
    if (!mode) {
      mode = compile(count);
      modes.set(count, mode);
    }
    return mode;
  }
  return { occlusion, motion, cull, batch, shaders, shadow, caster, maps, material, lights };
}
export type Pipelines = ReturnType<typeof pipelines>;
