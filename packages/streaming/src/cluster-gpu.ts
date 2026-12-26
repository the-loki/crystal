import type { Optional } from "@crystal/core";
import type { IndirectOcclusion } from "@crystal/renderer";
import type { Memory, ResourceScope, Size } from "@crystal/resources";
import { selectSource } from "./cluster-shaders.ts";

export function reserve(
  scope: ResourceScope,
  device: GPUDevice,
  memory: Optional<Memory>,
  label: string,
  cost: Size,
) {
  const ticket = memory?.reserve(label, cost);
  scope.defer(() => ticket?.release(device.queue.onSubmittedWorkDone()));
  return (name: string, size: number, usage: GPUBufferUsageFlags) =>
    scope.own(device.createBuffer({ size, label: name, usage }));
}

function selection(device: GPUDevice) {
  const types: GPUBufferBindingType[] = [
    "uniform",
    "read-only-storage",
    "read-only-storage",
    "read-only-storage",
    "read-only-storage",
    "storage",
    "storage",
    "uniform",
  ];
  const group = device.createBindGroupLayout({
    entries: types.map((type, binding) => ({
      binding,
      visibility: GPUShaderStage.COMPUTE,
      buffer: { type },
    })),
  });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [group] });
  const module = device.createShaderModule({
    label: "Projected cluster selection",
    code: selectSource(),
  });
  const pipeline = (entryPoint: string) =>
    device.createComputePipeline({ label: entryPoint, layout, compute: { module, entryPoint } });
  const variants = new WeakMap<GPUBindGroupLayout, GPUComputePipeline>();
  function occluded({ layout, wgsl }: IndirectOcclusion) {
    let result = variants.get(layout);
    if (!result) {
      result = device.createComputePipeline({
        label: "Camera clusters with hierarchical depth",
        layout: device.createPipelineLayout({ bindGroupLayouts: [group, layout] }),
        compute: {
          module: device.createShaderModule({ code: selectSource(wgsl) }),
          entryPoint: "cameraCut",
        },
      });
      variants.set(layout, result);
    }
    return result;
  }
  return { camera: pipeline("cameraCut"), shadow: pipeline("shadowCut"), group, occluded };
}
const programs = new WeakMap<GPUDevice, ReturnType<typeof selection>>();
export function selectors(device: GPUDevice) {
  let program = programs.get(device);
  if (!program) {
    program = selection(device);
    programs.set(device, program);
  }
  return program;
}
