import type { Optional } from "@crystal/core";
import { timedPass } from "@crystal/graph";
import type { LightFrame, LightPass } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { fixed, read, tileBuffer, upload } from "./buffers.ts";
import type { Light, LightOptions } from "./lights.ts";
import { compute, fragment, gridSource } from "./shaders.ts";

interface Grid {
  columns: number;
  rows: number;
  tiles: number;
  lights: number;
}

function dimensions(device: GPUDevice, frame: LightFrame, tileSize: number, lights: number): Grid {
  const columns = Math.ceil(frame.width / tileSize);
  const rows = Math.ceil(frame.height / tileSize);
  const tiles = columns * rows;
  if (
    Math.max(columns, rows) > device.limits.maxComputeWorkgroupsPerDimension ||
    tiles * lights > 0xffffffff
  )
    throw RangeError("Light grid exceeds dispatch or counter limits");
  return { columns, rows, tiles, lights };
}

export function createGrid(
  device: GPUDevice,
  settings: Required<LightOptions>,
  source: () => readonly Light[],
  detach: () => void,
  memory?: Memory,
) {
  const { tileSize, maxPerTile, maxLights } = settings;
  const visibility = GPUShaderStage.FRAGMENT;
  const module = device.createShaderModule({
    label: "Forward+ light culling",
    code: compute(settings),
  });
  const pipeline = device.createComputePipeline({
    label: "Forward+ light culling",
    layout: "auto",
    compute: { module },
  });
  const buffers = fixed(device, memory, maxLights);
  let lists: Optional<ReturnType<typeof tileBuffer>>;
  let latest: Optional<Grid>;
  let previous: Optional<WeakRef<readonly Light[]>>;
  let screen: Optional<string>;
  const pass: LightPass = {
    screen() {
      if (!latest) throw Error("No recorded lighting frame");
      screen ??= gridSource(settings);
      return { wgsl: screen, entries: lists?.entries ?? buffers.empty };
    },
    wgsl: fragment(settings),
    layout: [
      { binding: 3, visibility, buffer: { type: "uniform" } },
      { binding: 4, visibility, buffer: { type: "read-only-storage" } },
      { binding: 5, visibility, buffer: { type: "read-only-storage" } },
    ],
    record(encoder, frame) {
      const lights = source();
      const grid = dimensions(device, frame, tileSize, lights.length);
      if (!lights.length) {
        lists?.destroy();
        lists = undefined;
        buffers.update(frame, grid.columns, 0);
        encoder.clearBuffer(buffers.counts);
        latest = grid;
        return buffers.empty;
      }
      const bytes = grid.tiles * (maxPerTile + 1) * 4;
      if (lists?.size !== bytes) {
        const next = tileBuffer(device, memory, buffers, pipeline, bytes);
        lists?.destroy();
        lists = next;
      }
      if (previous?.deref() !== lights) {
        upload(device, memory, buffers.lights, lights);
        previous = new WeakRef(lights);
      }
      buffers.update(frame, grid.columns, lights.length);
      encoder.clearBuffer(buffers.counts);
      const compute = encoder.beginComputePass(
        timedPass(encoder, { label: "Forward+ light culling" }),
      );
      compute.setPipeline(pipeline);
      compute.setBindGroup(0, lists.group);
      compute.dispatchWorkgroups(grid.columns, grid.rows);
      compute.end();
      latest = grid;
      return lists.entries;
    },
    destroy() {
      buffers.destroy();
      lists?.destroy();
      detach();
    },
  };
  async function stats() {
    if (!latest) throw Error("No recorded lighting frame");
    const frame = latest;
    const counters = await read(device, memory, buffers.counts);
    return { ...frame, tileSize, maxPerTile, ...counters };
  }
  return { pass, stats };
}
