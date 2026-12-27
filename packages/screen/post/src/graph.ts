import { compileGraph, type Pass, timedPass } from "@crystal/graph";
import { createGraphTextures, type GraphTexture } from "@crystal/graph/textures";
import type { Memory } from "@crystal/resources";
import { bloom, composite } from "./shaders.ts";

interface Context {
  encoder: GPUCommandEncoder;
  target: GPUTextureView;
}

export function programs(
  device: GPUDevice,
  format: GPUTextureFormat,
  hdr: boolean,
  size: number,
  grade?: string,
) {
  const glare = device.createShaderModule({ label: "Bloom", code: bloom });
  const screen = device.createShaderModule({ label: "Display", code: composite(grade) });
  function pipeline(module: GPUShaderModule, entryPoint: string, output: GPUTextureFormat) {
    return device.createRenderPipeline({
      label: entryPoint,
      layout: "auto",
      vertex: { module, entryPoint: "fullscreen" },
      fragment: {
        module,
        entryPoint,
        targets: [{ format: output }],
        constants:
          module === screen
            ? { hardwareSRGB: Number(format.endsWith("-srgb")), sceneHDR: Number(hdr) }
            : {},
      },
    });
  }
  return {
    extract: pipeline(glare, "extract", "rgba16float"),
    reduce: pipeline(glare, "reduce", "rgba16float"),
    display: pipeline(screen, "compose", format),
    sampler: device.createSampler({ magFilter: "linear", minFilter: "linear" }),
    uniform: device.createBuffer({
      label: "Post settings",
      size,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    }),
  };
}

function draw(device: GPUDevice, pipeline: GPURenderPipeline, inputs: GPUBindingResource[]) {
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: inputs.map((resource, binding) => ({ binding, resource })),
  });
  return (encoder: GPUCommandEncoder, target: GPUTextureView) => {
    const pass = encoder.beginRenderPass(
      timedPass(encoder, {
        label: pipeline.label,
        colorAttachments: [{ view: target, loadOp: "clear", storeOp: "store" }],
      }),
    );
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
  };
}

function pyramid(size: GPUTexture, enabled: boolean) {
  const descriptors: Record<string, GraphTexture> = {};
  if (enabled)
    for (const scale of [2, 4, 8, 16]) {
      descriptors[`Bloom 1/${scale}`] = {
        width: Math.ceil(size.width / scale),
        height: Math.ceil(size.height / scale),
        format: "rgba16float",
      };
    }
  return descriptors;
}

function bind(
  device: GPUDevice,
  gpu: ReturnType<typeof programs>,
  scene: GPUTextureView,
  levels: GPUTextureView[],
) {
  const controls = { buffer: gpu.uniform };
  const stages = levels.map((view, i) => {
    const encode =
      i === 0
        ? draw(device, gpu.extract, [scene, gpu.sampler, controls])
        : draw(device, gpu.reduce, [levels[i - 1], gpu.sampler]);
    return (encoder: GPUCommandEncoder) => encode(encoder, view);
  });
  const glow = levels.length ? levels.slice(1) : [scene, scene, scene];
  const display = draw(device, gpu.display, [scene, gpu.sampler, controls, ...glow]);
  return { stages, display };
}

export function plan(
  device: GPUDevice,
  gpu: ReturnType<typeof programs>,
  scene: GPUTextureView,
  size: GPUTexture,
  enabled: boolean,
  memory?: Memory,
) {
  const descriptors = pyramid(size, enabled);
  const keys = Object.keys(descriptors);
  let encoded: ReturnType<typeof bind>;
  const steps: Pass<Context>[] = keys.map((name, i) => ({
    name,
    reads: [keys[i - 1] ?? "scene"],
    writes: [name],
    run: ({ encoder }) => encoded.stages[i](encoder),
  }));
  steps.push({
    name: "Display",
    reads: ["scene", ...keys.slice(1)],
    writes: ["output"],
    run: ({ encoder, target }) => encoded.display(encoder, target),
  });
  const graph = compileGraph(steps, { inputs: ["scene"], outputs: ["output"] });
  const group = createGraphTextures(device, graph, descriptors, {
    label: "Bloom pyramid",
    ...(memory && { memory }),
  });
  try {
    encoded = bind(device, gpu, scene, keys.map(group.view));
    const inspect = () => ({ ...graph.inspect(), transients: group.inspect() });
    return { enabled, run: graph.run, inspect, destroy: group.destroy };
  } catch (error) {
    group.destroy();
    throw error;
  }
}
