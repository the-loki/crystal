import type { Optional } from "@crystal/core";
import { compileGraph, timedPass } from "@crystal/graph";
import type { Memory } from "@crystal/resources";
import { type AutoExposureOptions, type ExposureFrame, frameFactors } from "./exposure-settings.ts";
import {
  binCount,
  controlBytes,
  gridLimit,
  histogramBytes,
  metering,
  stateBytes,
} from "./exposure-shader.ts";

interface Context {
  encoder: GPUCommandEncoder;
  scene: GPUTextureView;
  texture: GPUTexture;
}

function decode(bytes: ArrayBuffer) {
  const [multiplier, exposure, target, logLuminance, preExposure] = new Float32Array(
    bytes,
    histogramBytes,
    5,
  );
  const [samples, , frames] = new Uint32Array(bytes, histogramBytes + 20);
  if (!samples) throw Error("Submit an auto-exposed frame before reading the histogram");
  const histogram = Array.from(new Uint32Array(bytes, 0, binCount));
  return { frames, samples, histogram, logLuminance, preExposure, target, exposure, multiplier };
}

async function read(device: GPUDevice, memory: Optional<Memory>, state: GPUBuffer) {
  const lease = memory?.reserve("Exposure readback", { ram: stateBytes, vram: stateBytes });
  let buffer: Optional<GPUBuffer>;
  try {
    buffer = device.createBuffer({
      label: "Exposure readback",
      size: stateBytes,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(state, 0, buffer, 0, stateBytes);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    return decode(buffer.getMappedRange());
  } finally {
    buffer?.destroy();
    lease?.release(buffer ? device.queue.onSubmittedWorkDone() : undefined);
  }
}

function dispatch(
  encoder: GPUCommandEncoder,
  pipeline: GPUComputePipeline,
  group: GPUBindGroup,
  x = 1,
  y = 1,
) {
  const pass = encoder.beginComputePass(timedPass(encoder, { label: pipeline.label }));
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, group);
  pass.dispatchWorkgroups(x, y);
  pass.end();
}

function passes(device: GPUDevice, state: GPUBuffer, params: GPUBuffer, display: GPUBuffer) {
  const module = device.createShaderModule({ label: "Auto exposure", code: metering });
  const build = (label: string, entryPoint: string) =>
    device.createComputePipeline({
      layout: "auto",
      label,
      compute: { module, entryPoint },
    });
  const histogram = build("Exposure histogram", "histogram");
  const adapt = build("Eye adaptation", "adapt");
  const common = [
    { binding: 0, resource: { buffer: state } },
    { binding: 1, resource: { buffer: params } },
  ];
  const output = device.createBindGroup({ layout: adapt.getBindGroupLayout(0), entries: common });
  const groups = new WeakMap<GPUTextureView, GPUBindGroup>();
  function source(scene: GPUTextureView) {
    let group = groups.get(scene);
    if (!group) {
      group = device.createBindGroup({
        layout: histogram.getBindGroupLayout(0),
        entries: [...common, { binding: 2, resource: scene }],
      });
      groups.set(scene, group);
    }
    return group;
  }
  const count = (size: number) => Math.ceil(Math.min(size, gridLimit) / 8);
  return compileGraph<Context>(
    [
      {
        name: histogram.label,
        reads: ["scene"],
        writes: ["histogram"],
        run({ encoder, scene, texture }) {
          encoder.clearBuffer(state, 0, histogramBytes);
          dispatch(encoder, histogram, source(scene), count(texture.width), count(texture.height));
        },
      },
      {
        name: adapt.label,
        reads: ["histogram"],
        writes: ["exposure"],
        run({ encoder }) {
          dispatch(encoder, adapt, output);
          encoder.copyBufferToBuffer(state, histogramBytes, display, 0, 4);
        },
      },
    ],
    { inputs: ["scene"], outputs: ["exposure"] },
  );
}

const cost = { ram: controlBytes, vram: controlBytes + stateBytes };

function resources(device: GPUDevice, memory: Optional<Memory>, display: GPUBuffer) {
  const lease = memory?.reserve("Auto exposure", cost);
  let controls: Optional<GPUBuffer>, state: Optional<GPUBuffer>;
  function destroy() {
    controls?.destroy();
    state?.destroy();
    lease?.release(device.queue.onSubmittedWorkDone());
  }
  try {
    controls = device.createBuffer({
      label: "Metering controls",
      size: controlBytes,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    state = device.createBuffer({
      label: "Exposure history",
      size: stateBytes,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    const graph = passes(device, state, controls, display);
    const values = new Float32Array(controlBytes / 4);
    return { controls, state, graph, destroy, values };
  } catch (error) {
    destroy();
    throw error;
  }
}

export function exposure(
  device: GPUDevice,
  memory: Optional<Memory>,
  display: GPUBuffer,
  options: Required<AutoExposureOptions>,
) {
  const gpu = resources(device, memory, display);
  const { values } = gpu;
  let reading = false;
  let epoch = 1;
  function reset() {
    // A discarded encoder cannot consume the request stored in the next frame's uniform.
    epoch = (epoch % 0xffffff) + 1;
  }
  return {
    options,
    locked: false,
    reset,
    prepare(frame: ExposureFrame, manual: number) {
      const { low, high, min, max, gray } = this.options;
      const [up, down] = frameFactors(this.options, frame, this.locked);
      if (manual > 65536) throw RangeError("Display exposure exceeds metering range");
      if (frame.reset) reset();
      values.set([low, high, min, max, gray, frame.preExposure ?? 1, up, down, manual, epoch]);
      device.queue.writeBuffer(gpu.controls, 0, values);
    },
    run: gpu.graph.run,
    passes: gpu.graph.inspect().passes,
    status() {
      return {
        enabled: true as const,
        locked: this.locked,
        reading,
        options: { ...this.options },
        ...cost,
      };
    },
    async read() {
      if (reading) throw Error("Exposure readback already in progress");
      reading = true;
      try {
        return await read(device, memory, gpu.state);
      } finally {
        reading = false;
      }
    },
    destroy: gpu.destroy,
  };
}
