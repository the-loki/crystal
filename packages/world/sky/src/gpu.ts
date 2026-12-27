import type { Optional } from "@crystal/core";
import { timedPass } from "@crystal/graph";
import { type Memory, textureBytes } from "@crystal/resources";
import { scattering } from "./atmosphere/air.ts";
import { medium } from "./atmosphere/medium.ts";
import { diffuseTransport } from "./atmosphere/transport.ts";
import { noise } from "./clouds/noise.ts";
import { panorama } from "./clouds/panorama.ts";
import { parameterBytes } from "./settings.ts";

const air = { width: 256, height: 96 };
const hdr = "rgba16float";
function sampled() {
  return GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING;
}

function pipeline(device: GPUDevice, label: string, code: string) {
  const module = device.createShaderModule({ label, code });
  return device.createComputePipeline({ label, layout: "auto", compute: { module } });
}

function dispatch(
  device: GPUDevice,
  program: GPUComputePipeline,
  resources: GPUBindingResource[],
  x: number,
  y: number,
  z = 1,
) {
  const group = device.createBindGroup({
    layout: program.getBindGroupLayout(0),
    entries: resources.map((resource, binding) => ({ resource, binding })),
  });
  return (encoder: GPUCommandEncoder) => {
    const pass = encoder.beginComputePass(timedPass(encoder, { label: program.label }));
    pass.setPipeline(program);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(Math.ceil(x), Math.ceil(y), Math.ceil(z));
    pass.end();
  };
}

export function images(
  device: GPUDevice,
  memory: Optional<Memory>,
  width: number,
  height: number,
  layer?: GPUTextureView,
) {
  const panoramaBytes = textureBytes({ width, height, format: hdr });
  const airBytes = textureBytes({ ...air, format: hdr });
  const ticket = memory?.reserve("Sky panorama and scattering", {
    vram: panoramaBytes + airBytes + parameterBytes,
    ram: parameterBytes * 2,
  });
  const resources: (GPUBuffer | GPUTexture)[] = [];
  function destroy() {
    for (const item of resources) item.destroy();
    ticket?.release(resources.length ? device.queue.onSubmittedWorkDone() : undefined);
    resources.length = 0;
  }
  try {
    const params = device.createBuffer({
      label: "Sky parameters",
      size: parameterBytes,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    resources.push(params);
    const lut = device.createTexture({
      label: "Sky scattering",
      size: air,
      format: hdr,
      usage: sampled(),
    });
    resources.push(lut);
    const output = device.createTexture({
      label: "Sky panorama",
      size: { width, height },
      format: hdr,
      usage: sampled() | GPUTextureUsage.COPY_SRC,
    });
    resources.push(output);
    const linear = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "repeat",
    });
    const uniform = { buffer: params };
    const table = lut.createView(),
      view = output.createView();
    const entries = [uniform, view, linear].map((resource, index) => ({
      resource,
      binding: index + 2,
    }));
    function single(mode: "single" | "dust") {
      return dispatch(
        device,
        pipeline(device, "Sky scattering", scattering(mode)),
        [uniform, table],
        air.width / 8,
        air.height / 8,
      );
    }
    const clearAir = single("single");
    let dust: Optional<ReturnType<typeof dispatch>>;
    function scatter(encoder: GPUCommandEncoder, dusty: boolean) {
      if (dusty) {
        dust ??= single("dust");
        dust(encoder);
      } else clearAir(encoder);
    }
    const build = [uniform, view, table, linear];
    const emission = layer ? [layer] : [];
    const clear = dispatch(
      device,
      pipeline(device, "Sky panorama", panorama(false, !!layer)),
      [...build, ...emission],
      width / 8,
      height / 8,
    );
    return {
      params,
      output,
      entries,
      scatter,
      clear,
      build,
      emission,
      destroy,
      airBytes,
      panoramaBytes,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}

export function cloudPrograms(device: GPUDevice, layer = false) {
  const field = pipeline(device, "Cloud noise", noise);
  const label = "Sky panorama";
  const module = device.createShaderModule({ label, code: panorama(true, layer) });
  const programs = new Map<boolean, GPUComputePipeline>();
  function clouds(enhanced: boolean) {
    let program = programs.get(enhanced);
    if (!program) {
      const constants = { enhancedClouds: Number(enhanced) };
      program = device.createComputePipeline({
        label,
        layout: "auto",
        compute: { module, constants },
      });
      programs.set(enhanced, program);
    }
    return program;
  }
  const sampler = device.createSampler({
    addressModeU: "repeat",
    addressModeV: "repeat",
    addressModeW: "repeat",
    magFilter: "linear",
    minFilter: "linear",
  });
  return { field, clouds, sampler };
}

export function volume(
  device: GPUDevice,
  memory: Optional<Memory>,
  n: number,
  sky: ReturnType<typeof images>,
  programs: ReturnType<typeof cloudPrograms>,
) {
  const size = { width: n, height: n, depthOrArrayLayers: n };
  const format = "rgba8unorm",
    dimension = "3d";
  const bytes = textureBytes({ ...size, format, dimension });
  const ticket = memory?.reserve("Cloud noise", { vram: bytes });
  let texture: Optional<GPUTexture>;
  function destroy() {
    texture?.destroy();
    ticket?.release(texture ? device.queue.onSubmittedWorkDone() : undefined);
  }
  try {
    texture = device.createTexture({
      label: "Cloud noise",
      size,
      format,
      dimension,
      usage: sampled(),
    });
    const view = texture.createView();
    const generate = dispatch(device, programs.field, [view], n / 4, n / 4, n / 4);
    const resources = [...sky.build, view, programs.sampler];
    const passes = new Map<boolean, ReturnType<typeof dispatch>>();
    function draw(encoder: GPUCommandEncoder, enhanced: boolean) {
      let pass = passes.get(enhanced);
      if (!pass) {
        pass = dispatch(
          device,
          programs.clouds(enhanced),
          [...resources, ...sky.emission],
          sky.output.width / 8,
          sky.output.height / 8,
        );
        passes.set(enhanced, pass);
      }
      pass(encoder);
    }
    const entries = resources.map((resource, binding) => ({ resource, binding }));
    return { entries, generate, draw, bytes, destroy, ready: false };
  } catch (error) {
    destroy();
    throw error;
  }
}

export function diffusePrograms(device: GPUDevice) {
  return {
    generate: pipeline(device, "Sky multiple scattering", medium + diffuseTransport),
    scatter: pipeline(device, "Sky scattering", scattering("multiple")),
  };
}

export function diffuseTable(
  device: GPUDevice,
  memory: Optional<Memory>,
  sky: ReturnType<typeof images>,
  programs: ReturnType<typeof diffusePrograms>,
) {
  const size = { width: 48, height: 24 };
  const bytes = textureBytes({ ...size, format: hdr });
  const ticket = memory?.reserve("Sky multiple scattering", { vram: bytes });
  let texture: Optional<GPUTexture>;
  function destroy() {
    texture?.destroy();
    ticket?.release(texture ? device.queue.onSubmittedWorkDone() : undefined);
  }
  try {
    texture = device.createTexture({
      label: "Sky multiple scattering",
      size,
      format: hdr,
      usage: sampled(),
    });
    const [uniform, , table, sampler] = sky.build;
    const view = texture.createView();
    const generate = dispatch(device, programs.generate, [uniform, view], size.width, size.height);
    const scatter = dispatch(
      device,
      programs.scatter,
      [uniform, table, view, sampler],
      air.width / 8,
      air.height / 8,
    );
    return { bytes, destroy, generate, scatter };
  } catch (error) {
    destroy();
    throw error;
  }
}
