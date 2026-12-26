import { compileGraph, type Pass } from "@crystal/graph";
import { bloom, composite } from "./shaders.ts";

interface Context {
  encoder: GPUCommandEncoder;
  target: GPUTextureView;
}

export function programs(device: GPUDevice, format: GPUTextureFormat) {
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
        constants: module === screen ? { hardwareSRGB: Number(format.endsWith("-srgb")) } : {},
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
    const pass = encoder.beginRenderPass({
      label: pipeline.label,
      colorAttachments: [{ view: target, loadOp: "clear", storeOp: "store" }],
    });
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
) {
  const textures: GPUTexture[] = [];
  const steps: Pass<Context>[] = [];
  const controls = { buffer: gpu.uniform };
  const levels = [scene];
  const keys = ["scene"];
  if (enabled) {
    for (let i = 0; i < 4; i++) {
      const label = `Bloom 1/${2 ** (i + 1)}`;
      const half = (n: number) => Math.max(1, Math.ceil(n / 2 ** (i + 1)));
      const texture = device.createTexture({
        label,
        format: "rgba16float",
        size: [half(size.width), half(size.height)],
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
      });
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
      textures.push(texture);
      levels.push(view);
      keys.push(label);
    }
  }
  const glow = enabled ? levels.slice(2) : [scene, scene, scene];
  const encode = draw(device, gpu.display, [scene, gpu.sampler, controls, ...glow]);
  steps.push({
    name: "Display",
    reads: ["scene", ...keys.slice(2)],
    writes: ["output"],
    run: ({ encoder, target }) => encode(encoder, target),
  });
  const graph = compileGraph(steps, { inputs: ["scene"], outputs: ["output"] });
  return {
    enabled,
    run: graph.run,
    inspect: graph.inspect,
    destroy() {
      for (const tex of textures) tex.destroy();
    },
  };
}
