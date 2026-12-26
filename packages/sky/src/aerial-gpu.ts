import type { Optional } from "@crystal/core";
import { invert } from "@crystal/geometry";
import { timedPass } from "@crystal/graph";
import type { ScreenInputs } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { type AerialMode, aerialSize } from "./aerial-settings.ts";
import { aerialShader } from "./aerial-shader.ts";

export type AerialInputs = Pick<ScreenInputs, "depth" | "camera" | "preExposure">;

export function validate(hdr: GPUTexture, { depth, preExposure }: AerialInputs) {
  if (
    hdr.format !== "rgba16float" ||
    hdr.sampleCount !== 1 ||
    !(hdr.usage & GPUTextureUsage.RENDER_ATTACHMENT) ||
    depth.format !== "depth32float" ||
    ![1, 4].includes(depth.sampleCount) ||
    !(depth.usage & GPUTextureUsage.TEXTURE_BINDING) ||
    depth.width !== hdr.width ||
    depth.height !== hdr.height ||
    [depth, hdr].some(
      (t) => t.dimension !== "2d" || t.depthOrArrayLayers !== 1 || t.mipLevelCount !== 1,
    )
  )
    throw RangeError("Aerial clouds require matching HDR color and sampled depth");
  if (!(preExposure > 0) || !Number.isFinite(Math.fround(preExposure)))
    throw RangeError("Invalid aerial pre-exposure");
}

export function relativeMatrix({ viewProjection, position }: AerialInputs["camera"]) {
  const m = viewProjection.slice();
  const [x, y, z] = position;
  // Remove large world-space translations before the inverse is rounded to GPU precision.
  for (let row = 0; row < 4; row++) m[row + 12] += m[row] * x + m[row + 4] * y + m[row + 8] * z;
  const inverse = invert(m);
  if (inverse[11] === 0) throw RangeError("Aerial clouds require a perspective projection");
  return inverse;
}

export function allocate(
  device: GPUDevice,
  w: number,
  h: number,
  mode: AerialMode,
  memory: Optional<Memory>,
) {
  const dims = aerialSize(w, h, mode);
  const { uniformBytes, layerBytes, width, height } = dims;
  const ticket = memory?.reserve("Aerial clouds", {
    vram: uniformBytes + layerBytes,
    ram: uniformBytes,
  });
  let layer: Optional<GPUTexture>;
  let camera: Optional<GPUBuffer>;
  function destroy() {
    layer?.destroy();
    camera?.destroy();
    ticket?.release(camera || layer ? device.queue.onSubmittedWorkDone() : undefined);
  }
  try {
    const values = new Float32Array(uniformBytes / 4);
    camera = device.createBuffer({
      label: "Aerial camera",
      size: uniformBytes,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    if (layerBytes)
      layer = device.createTexture({
        label: "Aerial cloud layer",
        size: { width, height },
        format: "rgba16float",
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
    return { w, h, mode, dims, layer, camera, values, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}

export function programs(device: GPUDevice, samples: number, half: boolean, upper = false) {
  const module = device.createShaderModule({
    label: "Aerial clouds",
    code: aerialShader(samples, upper),
  });
  const compose: GPUBlendState = {
    color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
    alpha: { srcFactor: "zero", dstFactor: "one" },
  };
  function pipeline(label: string, entryPoint: string, blend?: GPUBlendState) {
    return device.createRenderPipeline({
      label,
      layout: "auto",
      vertex: { module },
      fragment: {
        module,
        entryPoint,
        targets: [{ format: "rgba16float", ...(blend && { blend }) }],
      },
    });
  }
  return {
    trace: half ? pipeline("Aerial cloud rays", "traceHalf") : undefined,
    combine: pipeline("Aerial clouds", half ? "reconstruct" : "direct", compose),
  };
}

export function bindings(
  device: GPUDevice,
  resources: ReturnType<typeof allocate>,
  pipelines: ReturnType<typeof programs>,
  hdr: GPUTexture,
  depth: GPUTexture,
  weather: readonly GPUBindGroupEntry[],
  upper?: GPUTextureView,
) {
  const layer = resources.layer?.createView();
  const entries = [
    ...weather,
    ...(upper ? [{ binding: 9, resource: upper }] : []),
    { binding: 6, resource: depth.createView() },
    { binding: 7, resource: { buffer: resources.camera } },
  ];
  function bind(program: GPURenderPipeline, view: GPUTextureView, load: boolean) {
    const group = device.createBindGroup({ layout: program.getBindGroupLayout(0), entries });
    return (encoder: GPUCommandEncoder) => {
      const pass = encoder.beginRenderPass(
        timedPass(encoder, {
          label: program.label,
          colorAttachments: [{ view, loadOp: load ? "load" : "clear", storeOp: "store" }],
        }),
      );
      pass.setPipeline(program);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
    };
  }
  const trace = layer && pipelines.trace && bind(pipelines.trace, layer, false);
  if (layer) entries.push({ binding: 8, resource: layer });
  const combine = bind(pipelines.combine, hdr.createView(), true);
  return {
    matches: (color: GPUTexture, source: GPUTexture, entries: readonly GPUBindGroupEntry[]) =>
      color === hdr && source === depth && entries === weather,
    record(encoder: GPUCommandEncoder) {
      trace?.(encoder);
      combine(encoder);
    },
  };
}
