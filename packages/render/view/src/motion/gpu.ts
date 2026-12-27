import type { Optional } from "@crystal/core";
import { timedPass } from "@crystal/graph";
import type { TemporalInputs } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { type MotionMode, motionSize } from "./settings.ts";
import { composite, gather, tiles } from "./shaders.ts";

export function validate(
  hdr: GPUTexture,
  { motion, depth, jitter }: TemporalInputs,
  reactive?: GPUTexture,
) {
  if (
    hdr.format !== "rgba16float" ||
    !(hdr.usage & GPUTextureUsage.RENDER_ATTACHMENT) ||
    motion.format !== "rg16float" ||
    depth.format !== "depth32float" ||
    (reactive && reactive.format !== "r8unorm")
  )
    throw RangeError("Expected HDR, motion vectors, depth and an optional reactive mask");
  if (jitter.length !== 2 || !jitter.every((x) => Number.isFinite(x) && Math.abs(x) <= 0.5))
    throw RangeError("Invalid motion jitter");
  for (const t of [hdr, motion, depth, reactive]) {
    if (!t) continue;
    if (
      t.dimension !== "2d" ||
      t.depthOrArrayLayers !== 1 ||
      t.sampleCount !== 1 ||
      t.mipLevelCount !== 1 ||
      !(t.usage & GPUTextureUsage.TEXTURE_BINDING) ||
      (t !== hdr && (t.width !== motion.width || t.height !== motion.height))
    )
      throw RangeError("Expected compatible single-sample motion inputs");
  }
}

export function allocate(
  device: GPUDevice,
  w: number,
  h: number,
  vw: number,
  vh: number,
  mode: MotionMode,
  memory?: Memory,
) {
  const dims = motionSize(w, h, vw, vh, mode);
  const { uniformBytes, layerBytes, tileBytes } = dims;
  const ticket = memory?.reserve("Motion blur", {
    vram: uniformBytes + layerBytes + tileBytes,
    ram: uniformBytes + 64,
  });
  const owned: (GPUTexture | GPUBuffer)[] = [];
  function destroy(after?: Promise<unknown>) {
    for (const item of owned) item.destroy();
    ticket?.release(after);
  }
  function texture(label: string, width: number, height: number, copy = false) {
    const t = device.createTexture({
      label,
      size: [width, height],
      format: "rgba16float",
      usage:
        GPUTextureUsage.STORAGE_BINDING |
        GPUTextureUsage.TEXTURE_BINDING |
        (copy ? GPUTextureUsage.COPY_SRC : 0),
    });
    owned.push(t);
    return t;
  }
  try {
    const params = device.createBuffer({
      label: "Motion parameters",
      size: uniformBytes,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
    });
    owned.push(params);
    return {
      w,
      h,
      vw,
      vh,
      mode,
      dims,
      params,
      values: new Float32Array(uniformBytes / 4),
      camera: new Float32Array(16),
      grid: texture("Motion tiles", dims.tileWidth, dims.tileHeight),
      layer: texture("Motion layer", dims.width, dims.height, true),
      destroy: () => destroy(device.queue.onSubmittedWorkDone()),
    };
  } catch (error) {
    destroy();
    throw error;
  }
}

export function programs(device: GPUDevice) {
  const compute = (label: string, code: string) =>
    device.createComputePipeline({
      label,
      layout: "auto",
      compute: { module: device.createShaderModule({ label, code }) },
    });
  const module = device.createShaderModule({ label: "Motion composite", code: composite });
  const blend = device.createRenderPipeline({
    label: "Motion composite",
    layout: "auto",
    vertex: { module, entryPoint: "tri" },
    fragment: {
      module,
      entryPoint: "blend",
      targets: [
        {
          format: "rgba16float",
          blend: {
            color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
            alpha: { srcFactor: "zero", dstFactor: "one" },
          },
        },
      ],
    },
  });
  return {
    point: device.createSampler(),
    sampler: device.createSampler({ minFilter: "linear", magFilter: "linear" }),
    reduce: compute("Motion tiles", tiles),
    filter: compute("Motion gather", gather),
    blend,
  };
}

export type Resources = ReturnType<typeof allocate>;
export type Programs = ReturnType<typeof programs>;
function dispatch(
  encoder: GPUCommandEncoder,
  pipeline: GPUComputePipeline,
  group: GPUBindGroup,
  w: number,
  h: number,
) {
  const pass = encoder.beginComputePass(timedPass(encoder, { label: pipeline.label }));
  try {
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(w, h);
  } finally {
    pass.end();
  }
}

export function bindings(
  device: GPUDevice,
  shader: Programs,
  r: Resources,
  hdr: GPUTexture,
  { motion, depth }: TemporalInputs,
  reactive?: GPUTexture,
) {
  function group(
    pipeline: GPUComputePipeline | GPURenderPipeline,
    ...resources: GPUBindingResource[]
  ) {
    return device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: resources.map((resource, binding) => ({ resource, binding })),
    });
  }
  const uniform = { buffer: r.params },
    z = depth.createView(),
    v = motion.createView();
  const image = hdr.createView(),
    mask = reactive?.createView() ?? v;
  const layer = r.layer.createView(),
    grid = r.grid.createView();
  const reduce = group(shader.reduce, uniform, z, v, grid);
  const filter = group(
    shader.filter,
    uniform,
    z,
    v,
    grid,
    image,
    mask,
    layer,
    shader.sampler,
    shader.point,
  );
  const blend = group(shader.blend, uniform, z, layer, mask);
  function record(encoder: GPUCommandEncoder, reuse: boolean) {
    const { dims } = r;
    if (!reuse) {
      dispatch(encoder, shader.reduce, reduce, dims.tileWidth, dims.tileHeight);
      dispatch(
        encoder,
        shader.filter,
        filter,
        Math.ceil(dims.width / 8),
        Math.ceil(dims.height / 8),
      );
    }
    const pass = encoder.beginRenderPass(
      timedPass(encoder, {
        label: shader.blend.label,
        colorAttachments: [{ view: image, loadOp: "load", storeOp: "store" }],
      }),
    );
    try {
      pass.setPipeline(shader.blend);
      pass.setBindGroup(0, blend);
      pass.draw(3);
    } finally {
      pass.end();
    }
  }
  const matches = (display: GPUTexture, frame: TemporalInputs, mask: Optional<GPUTexture>) =>
    hdr === display && motion === frame.motion && depth === frame.depth && reactive === mask;
  return { record, matches, motion };
}
