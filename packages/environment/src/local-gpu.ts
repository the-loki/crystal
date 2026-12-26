import { timedPass } from "@crystal/graph";
import { type Memory, ResourceScope } from "@crystal/resources";
import { convolve, cube } from "./bake.ts";
import { filter } from "./filter.ts";
import { controlBytes, type Draw, type LocalSize } from "./local-data.ts";
import { captureSource } from "./local-wgsl.ts";

function program(device: GPUDevice, control: GPUBuffer, items: GPUBuffer) {
  const module = device.createShaderModule({
    label: "Local reflection capture",
    code: captureSource,
  });
  const pipeline = device.createRenderPipeline({
    label: "Local reflection",
    layout: "auto",
    vertex: {
      module,
      entryPoint: "captureVertex",
      buffers: [
        {
          arrayStride: 48,
          attributes: [0, 12, 32].map((offset, shaderLocation) => ({
            format: "float32x3",
            offset,
            shaderLocation,
          })),
        },
      ],
    },
    fragment: { module, entryPoint: "captureFragment", targets: [{ format: "rgba16float" }] },
    depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "greater" },
  });
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: control } },
      { binding: 1, resource: { buffer: items } },
    ],
  });
  return { pipeline, group };
}

function roughnessLevels(device: GPUDevice, texture: GPUTexture) {
  const module = device.createShaderModule({ label: "Local reflection filter", code: filter });
  const sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  const pipeline = device.createComputePipeline({
    label: "Local reflection roughness",
    layout: "auto",
    compute: { module, entryPoint: "shrink" },
  });
  const steps = [];
  for (let i = 1; i < texture.mipLevelCount; i++)
    steps.push(convolve(device, sampler, pipeline, cube(texture, 1, i - 1), texture, i));
  return steps;
}

function recordFace(
  encoder: GPUCommandEncoder,
  state: ReturnType<typeof program>,
  depth: GPUTextureView,
  view: GPUTextureView,
  draws: Draw[],
  offset: number,
) {
  const pass = encoder.beginRenderPass(
    timedPass(encoder, {
      label: "Local reflection face",
      colorAttachments: [{ view, loadOp: "clear", clearValue: [0, 0, 0, 0], storeOp: "store" }],
      depthStencilAttachment: {
        view: depth,
        depthLoadOp: "clear",
        depthClearValue: 0,
        depthStoreOp: "discard",
      },
    }),
  );
  try {
    pass.setPipeline(state.pipeline);
    pass.setBindGroup(0, state.group);
    for (const { geometry, first, count } of draws) {
      pass.setVertexBuffer(0, geometry.vertex);
      pass.setIndexBuffer(geometry.index, "uint32");
      pass.drawIndexed(geometry.count, count, 0, 0, offset + first);
    }
  } finally {
    pass.end();
  }
}

interface CaptureStorage {
  record(
    encoder: GPUCommandEncoder,
    data: Float32Array<ArrayBuffer>,
    draws: Draw[],
    bytes: number,
  ): void;
  texture: GPUTexture;
  entries: GPUBindGroupEntry[];
  destroy(): void;
}

export function allocateCapture(
  device: GPUDevice,
  config: LocalSize,
  memory?: Memory,
): CaptureStorage {
  return ResourceScope.build((scope) => {
    const { ram, vram, size, levels, capacity } = config;
    const reservation = memory?.reserve("Local reflections", { ram, vram });
    if (reservation) scope.defer(() => reservation.release(device.queue.onSubmittedWorkDone()));
    const control = scope.own(
      device.createBuffer({
        label: "Local reflection controls",
        size: controlBytes,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      }),
    );
    const items = scope.own(
      device.createBuffer({
        label: "Local reflection instances",
        size: ram - controlBytes,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      }),
    );
    const texture = scope.own(
      device.createTexture({
        size: [size, size, 6],
        format: "rgba16float",
        label: "Local radiance",
        mipLevelCount: levels,
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.RENDER_ATTACHMENT |
          GPUTextureUsage.STORAGE_BINDING |
          GPUTextureUsage.COPY_SRC,
      }),
    );
    const depth = scope
      .own(
        device.createTexture({
          size: [size, size],
          format: "depth32float",
          label: "Local reflection depth",
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        }),
      )
      .createView();
    const targets = Array.from({ length: 6 }, (_, baseArrayLayer) =>
      texture.createView({ baseArrayLayer, dimension: "2d", arrayLayerCount: 1, mipLevelCount: 1 }),
    );
    const material = program(device, control, items);
    const filter = roughnessLevels(device, texture);
    const entries: GPUBindGroupEntry[] = [
      { binding: 22, resource: cube(texture) },
      { binding: 23, resource: { buffer: control } },
    ];
    function record(
      encoder: GPUCommandEncoder,
      data: Float32Array<ArrayBuffer>,
      draws: Draw[],
      bytes: number,
    ) {
      device.queue.writeBuffer(control, 0, data.buffer, 0, controlBytes);
      if (bytes) device.queue.writeBuffer(items, 0, data.buffer, controlBytes, bytes);
      for (let i = 0; i < 6; i++)
        recordFace(encoder, material, depth, targets[i], draws, i * capacity);
      for (const step of filter) step(encoder);
    }
    return { record, texture, entries };
  });
}
