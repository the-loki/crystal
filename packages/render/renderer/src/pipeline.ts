import type { Optional } from "@crystal/core";
import type { Allocation } from "./allocation.ts";
import type { IndirectMesh } from "./draw/indirect.ts";
import { lightmaps } from "./materials/maps.ts";
import type { Variant } from "./materials/pbr.ts";
import { meshSource, skySource } from "./materials/shaders.ts";
import type { LightPass, RendererOptions, ShadowPass, SurfaceProgram } from "./types.ts";
import { cullSource } from "./visibility/cull.ts";
import { Occlusion } from "./visibility/occlusion.ts";

const vertexLayout: GPUVertexBufferLayout = {
  arrayStride: 48,
  attributes: [
    { shaderLocation: 0, offset: 0, format: "float32x3" },
    { shaderLocation: 1, offset: 12, format: "float32x3" },
    { shaderLocation: 2, offset: 24, format: "float32x2" },
    { shaderLocation: 3, offset: 32, format: "float32x4" },
  ],
};

const extraLayout: GPUVertexBufferLayout = {
  arrayStride: 20,
  attributes: [
    { shaderLocation: 4, offset: 0, format: "float32x4" },
    { shaderLocation: 5, offset: 16, format: "float32" },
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

function batchLayout(device: GPUDevice, motion: boolean, pull = false) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  return device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: VERTEX, buffer: { type: "read-only-storage" } },
      { binding: 2, visibility: VERTEX, buffer: { type: "read-only-storage" } },
      ...(motion
        ? [{ binding: 3, visibility: VERTEX, buffer: { type: "read-only-storage" as const } }]
        : []),
      ...(pull
        ? [{ binding: 4, visibility: VERTEX, buffer: { type: "read-only-storage" as const } }]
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
    compare: "greater-equal",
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

interface Mode {
  batch: GPUBindGroupLayout;
  shadow: ShadowPass;
  maps: ReturnType<typeof lightmaps>;
  material: RendererOptions["material"];
  targets: GPUColorTargetState[];
  constants: Record<string, number>;
}

function transparentTargets(target: GPUColorTargetState, index: number): GPUColorTargetState {
  if (index !== 0) return { ...target, writeMask: 0 };
  return {
    ...target,
    blend: {
      color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" },
      alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
    },
  };
}

function meshVariant(
  device: GPUDevice,
  kind: Variant,
  module: GPUShaderModule,
  { batch, shadow, maps, material, targets, constants }: Mode,
  pull = false,
) {
  const textured = kind !== "plain";
  const buffers = pull ? [] : kind === "attributes" ? [vertexLayout, extraLayout] : [vertexLayout];
  const vertex = { module, entryPoint: "forward", buffers };
  const group = textured ? maps.pbrLayout() : maps.layout;
  const layout = device.createPipelineLayout({
    bindGroupLayouts: [batch, shadow.layout, group, ...(material ? [material.layout] : [])],
  });
  const pipelines = new Map<number, GPURenderPipeline>();
  let depth: Optional<GPURenderPipeline>;
  function caster() {
    depth ??= device.createRenderPipeline({
      label: textured ? "Masked casters" : "Shadow casters",
      layout: device.createPipelineLayout({
        bindGroupLayouts: textured
          ? [batch, shadow.casterLayout ?? null, group]
          : shadow.casterLayout
            ? [batch, shadow.casterLayout]
            : [batch],
      }),
      vertex: { module, entryPoint: textured ? "maskedCaster" : "caster", buffers },
      ...(textured ? { fragment: { module, entryPoint: "coverage", targets: [] } } : {}),
      depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "greater" },
    });
    return depth;
  }
  function forward(count: number, transparent = false) {
    const key = transparent ? -count : count;
    let result = pipelines.get(key);
    if (!result) {
      result = device.createRenderPipeline({
        label: textured ? "Forward PBR" : "Forward",
        layout,
        multisample: { count },
        vertex,
        fragment: {
          module,
          entryPoint: "shade",
          targets: transparent ? targets.map(transparentTargets) : targets,
          constants: { ...constants, translucent: Number(transparent) },
        },
        depthStencil: {
          format: "depth32float",
          depthWriteEnabled: !transparent,
          depthCompare: "greater",
        },
      });
      pipelines.set(key, result);
    }
    return result;
  }
  return { vertex, caster, forward };
}

export function pipelines(
  allocation: Allocation,
  device: GPUDevice,
  format: GPUTextureFormat,
  uniform: GPUBuffer,
  shadowSize: number,
  {
    surfaceWGSL = "",
    indirect,
    irradiance,
    skyWGSL,
    sky: provider,
    material,
    shadow: plugin,
    sunFilter,
    motion = false,
    surfaceData = false,
    occlusion: enabled = false,
    memory,
  }: RendererOptions,
  custom?: ShadowPass,
  lights?: LightPass,
) {
  const compute = computeLayout(device);
  const layout = device.createPipelineLayout({ bindGroupLayouts: [compute] });
  const module = device.createShaderModule({ label: "Cull", code: cullSource() });
  const cull = device.createComputePipeline({
    label: "Frustum culling",
    layout,
    compute: { module, entryPoint: "cull" },
  });
  let ordered: Optional<GPUComputePipeline>;
  const expand = () =>
    (ordered ??= device.createComputePipeline({
      label: "Compact transparent instances",
      layout,
      compute: { module, entryPoint: "expand" },
    }));
  const mesh = (variant: Variant, source?: IndirectMesh["pull"], program = surfaceWGSL) => {
    const { functions = "", body } =
      typeof program === "function" ? program(variant) : { body: program };
    return device.createShaderModule({
      label: `Mesh ${variant}`,
      code: `${material?.code ?? ""}\n${functions}\n${meshSource(body, plugin, lights?.wgsl, motion, variant, indirect?.wgsl, surfaceData, source?.(variant === "attributes"), irradiance?.wgsl, sunFilter?.wgsl)}`,
    });
  };
  const sky = device.createShaderModule({
    label: "Sky",
    code: skySource(skyWGSL, motion, provider?.wgsl),
  });
  const batch = batchLayout(device, motion);
  const shadow = custom ?? shadowPass(allocation, device, shadowSize);
  const maps = lightmaps(device, allocation, lights, indirect, irradiance, sunFilter);
  const constants = {
    srgb: Number(format.endsWith("-srgb")),
    linearHDR: Number(format === "rgba16float"),
  };
  const targets: GPUColorTargetState[] = [{ format }];
  if (motion) targets.push({ format: "rg16float" });
  if (surfaceData) targets.push({ format: "rgba16float" }, { format: "rgba8unorm" });
  const mode: Mode = { batch, shadow, maps, material, targets, constants };
  function family(batch: GPUBindGroupLayout, source?: IndirectMesh["pull"]) {
    const defaults = new Map<Variant, ReturnType<typeof meshVariant>>();
    const programs = new WeakMap<SurfaceProgram, typeof defaults>();
    function variant(mapped = false, extra = false, program?: SurfaceProgram) {
      let variants = defaults;
      if (program && program !== surfaceWGSL) {
        const previous = programs.get(program);
        variants = previous ?? new Map();
        if (!previous) programs.set(program, variants);
      }
      const kind = mapped ? (extra ? "attributes" : "maps") : "plain";
      let shader = variants.get(kind);
      if (!shader) {
        shader = meshVariant(
          device,
          kind,
          mesh(kind, source, program),
          { ...mode, batch },
          !!source,
        );
        variants.set(kind, shader);
      }
      return shader;
    }
    return { batch, variant };
  }
  const regular = family(batch);
  const plain = regular.variant();
  plain.caster();
  const occlusion = enabled
    ? new Occlusion(device, memory, compute, batch, plain.vertex)
    : undefined;
  const sources = new WeakMap<IndirectMesh["pull"], typeof regular>();
  function surfaces(source?: IndirectMesh["pull"]) {
    if (!source) return regular;
    let cached = sources.get(source);
    if (!cached) {
      cached = family(batchLayout(device, motion, true), source);
      sources.set(source, cached);
    }
    return cached;
  }
  function compile(count: number) {
    const background = device.createRenderPipeline({
      label: "Sky",
      layout: "auto",
      multisample: { count },
      vertex: { module: sky, entryPoint: "skyVertex" },
      fragment: {
        module: sky,
        entryPoint: "skyFragment",
        targets: surfaceData
          ? targets.map((target, i) => (i > Number(motion) ? { ...target, writeMask: 0 } : target))
          : targets,
        constants,
      },
      depthStencil: {
        format: "depth32float",
        depthWriteEnabled: false,
        depthCompare: "greater-equal",
      },
    });
    const environment = device.createBindGroup({
      layout: background.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniform } }, ...(provider?.entries ?? [])],
    });
    return { background, environment, count };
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
  return {
    occlusion,
    motion,
    cull,
    expand,
    surfaces,
    shadowSize: shadow.resolution ?? (shadowSize || 2048),
    shaders,
    shadow,
    maps,
    sunFilter,
    material,
    lights,
  };
}
export type Pipelines = ReturnType<typeof pipelines>;
