import { compileGraph, type Pass, timedPass } from "@crystal/graph";
import type { Memory } from "@crystal/resources";
import { bloom, composite } from "./shaders.ts";
import { targets } from "./targets.ts";

interface Context {
  encoder: GPUCommandEncoder;
  target: GPUTextureView;
}

export function programs(device: GPUDevice, format: GPUTextureFormat, hdr: boolean) {
  const glare = device.createShaderModule({ label: "Bloom", code: bloom });
  const screen = device.createShaderModule({ label: "Display", code: composite });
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
      size: 48,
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

export function plan(
  device: GPUDevice,
  gpu: ReturnType<typeof programs>,
  scene: GPUTextureView,
  size: GPUTexture,
  enabled: boolean,
  memory?: Memory,
) {
  const sizes = Array.from({ length: enabled ? 4 : 0 }, (_, i) => {
    const factor = 2 ** (i + 1);
    return {
      width: Math.ceil(size.width / factor),
      height: Math.ceil(size.height / factor),
      format: "rgba16float" as const,
      label: `Bloom 1/${factor}`,
    };
  });
  const group = targets(device, memory, "Bloom pyramid", sizes);
  try {
    const graph = compile(device, gpu, scene, group.textures);
    return { enabled, run: graph.run, inspect: graph.inspect, destroy: group.destroy };
  } catch (error) {
    group.destroy();
    throw error;
  }
}

function compile(
  device: GPUDevice,
  gpu: ReturnType<typeof programs>,
  scene: GPUTextureView,
  textures: GPUTexture[],
) {
  const steps: Pass<Context>[] = [];
  const controls = { buffer: gpu.uniform };
  const levels = [scene];
  const keys = ["scene"];
  for (const [i, texture] of textures.entries()) {
    const label = texture.label;
    const view = texture.createView();
    const input = [levels[i], gpu.sampler];
    const encode =
      i === 0 ? draw(device, gpu.extract, [...input, controls]) : draw(device, gpu.reduce, input);
    steps.push({
      name: label,
      reads: [keys[i]],
      writes: [label],
      run: ({ encoder }) => encode(encoder, view),
    });
    levels.push(view);
    keys.push(label);
  }
  const glow = textures.length ? levels.slice(2) : [scene, scene, scene];
  const encode = draw(device, gpu.display, [scene, gpu.sampler, controls, ...glow]);
  steps.push({
    name: "Display",
    reads: ["scene", ...keys.slice(2)],
    writes: ["output"],
    run: ({ encoder, target }) => encode(encoder, target),
  });
  return compileGraph(steps, { inputs: ["scene"], outputs: ["output"] });
}
