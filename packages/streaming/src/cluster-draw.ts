import type { Frame, IndirectBindings, IndirectDraw, IndirectOcclusion } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { ClusterFeedback } from "./cluster-feedback.ts";
import { reserve, selectors } from "./cluster-gpu.ts";
import { counters, drawBytes, groupTriangles } from "./cluster-table.ts";

export const displays = ["shaded", "pages", "meshlets", "residency"] as const;
export interface ClusterSettings {
  display: (typeof displays)[number];
  errorPixels: number;
  shadowErrorPixels: number;
}
export interface Tables {
  heap: GPUBuffer;
  nodes: GPUBuffer;
  address: GPUBuffer;
  meshlets: number;
  settings: ClusterSettings;
  refresh: () => void;
  feed: () => void;
  views: Set<ClusterFeedback>;
}

function buffers(scope: ResourceScope, input: IndirectBindings, source: Tables) {
  const { device, capacity, memory } = input;
  const pages = source.address.size / 4;
  const size = drawBytes(
    source.meshlets,
    capacity,
    Math.min(device.limits.maxBufferSize, device.limits.maxStorageBufferBindingSize),
  );
  const feedbackBytes = 4 * (counters + 3 * pages);
  const vram = size + feedbackBytes * 3 + 24 + 16;
  const ram = feedbackBytes * 3 + 16;
  const make = reserve(scope, device, memory, "Visible meshlets, commands and feedback", {
    vram,
    ram,
  });
  const { STORAGE, INDIRECT, UNIFORM, COPY_SRC, COPY_DST, MAP_READ } = GPUBufferUsage;
  const records = make("Visible meshlets", size, STORAGE);
  const args = make(
    "Cluster draws and requests",
    feedbackBytes,
    STORAGE | COPY_DST | COPY_SRC | INDIRECT,
  );
  const work = make("Cluster workgroups", 24, COPY_DST | INDIRECT);
  const limits = make("Cluster pixel targets", 16, COPY_DST | UNIFORM);
  const read = () => make("Cluster feedback", feedbackBytes, COPY_DST | MAP_READ);
  const feedback = scope.own(new ClusterFeedback([read(), read()], source.feed));
  const groups = Math.ceil(pages / 64);
  device.queue.writeBuffer(
    args,
    0,
    new Uint32Array([groupTriangles * 3, 0, 0, 0, groupTriangles * 3]),
  );
  device.queue.writeBuffer(work, 0, new Uint32Array([groups, 0, 1, groups, 0, 1]));
  source.views.add(feedback);
  scope.defer(() => {
    source.views.delete(feedback);
    source.feed();
  });
  return { records, args, work, limits, feedback };
}

export function bindDraw(input: IndirectBindings, source: Tables): IndirectDraw {
  return ResourceScope.build((scope) => {
    const { device, frame, instances, visible, draw, shadowSize } = input;
    const { nodes, heap, address, settings } = source;
    const { records, args, work, limits, feedback } = buffers(scope, input, source);
    const programs = selectors(device);
    const group = device.createBindGroup({
      layout: programs.group,
      entries: [frame, instances, visible, nodes, address, records, args, limits].map(
        (buffer, binding) => ({ binding, resource: { buffer } }),
      ),
    });
    const pixels = new Float32Array(4);
    function update(view: Frame) {
      const x = Math.fround(view.width / (2 * settings.errorPixels));
      const y = Math.fround(view.height / (2 * settings.errorPixels));
      const shadow = Math.fround(shadowSize / (2 * settings.shadowErrorPixels));
      const mode = displays.indexOf(settings.display);
      if (pixels[0] === x && pixels[1] === y && pixels[2] === shadow && pixels[3] === mode) return;
      pixels.set([x, y, shadow, mode]);
      device.queue.writeBuffer(limits, 0, pixels);
    }
    function record(
      encoder: GPUCommandEncoder,
      view: Frame,
      batchIndex: number,
      occlusion?: IndirectOcclusion,
    ) {
      const batch = view.batches[batchIndex];
      if (batch.instances.length > Math.min(65535, device.limits.maxComputeWorkgroupsPerDimension))
        throw RangeError("Split this indirect batch into fewer instances");
      const shadow = view.shadows !== false && batch.castShadow !== false && !batch.transparent;
      source.refresh();
      update(view);
      encoder.clearBuffer(args, 4, 12);
      encoder.clearBuffer(args, 20);
      // The rasterizer's instance counts are also the Y dimensions of the two cuts.
      encoder.copyBufferToBuffer(draw, 4, work, 4, 4);
      if (shadow) encoder.copyBufferToBuffer(draw, 24, work, 16, 4);
      const pass = encoder.beginComputePass({ label: "Select visible clusters" });
      pass.setBindGroup(0, group);
      if (occlusion) pass.setBindGroup(1, occlusion.group);
      pass.setPipeline(occlusion ? programs.occluded(occlusion) : programs.camera);
      pass.dispatchWorkgroupsIndirect(work, 0);
      if (shadow) {
        pass.setPipeline(programs.shadow);
        pass.dispatchWorkgroupsIndirect(work, 12);
      }
      pass.end();
      feedback.capture(encoder, args);
    }
    return { records, heap, args, record };
  });
}
