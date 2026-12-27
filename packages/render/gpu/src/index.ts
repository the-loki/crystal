import { notify, submitCommands } from "./submit.ts";

export { onFrameAbort, submitCommands } from "./submit.ts";

import { diagnostics } from "./diagnostics.ts";

export type { GPUIssue } from "./diagnostics.ts";

import { readPixels } from "./readback.ts";

export { type PixelRegion, type Pixels, pixelLayout, readPixels } from "./readback.ts";

export interface GPUFrame {
  readonly view: GPUTextureView;
  readonly encoder: GPUCommandEncoder;
  readonly width: number;
  readonly height: number;
  readonly frame: number;
  afterSubmit(callback: () => void): void;
}

export type Draw = (frame: GPUFrame) => void;
type Canvas = HTMLCanvasElement | OffscreenCanvas;

export async function openGPU(
  canvas: Canvas,
  { gpuTiming = false, ...options }: GPURequestAdapterOptions & { gpuTiming?: boolean } = {
    powerPreference: "high-performance",
  },
) {
  const gpu = globalThis.navigator?.gpu;
  if (!gpu)
    throw Error("WebGPU requires browser support and a secure context (HTTPS or localhost)");
  const context = canvas.getContext("webgpu");
  if (!context) throw Error("Cannot bind this canvas to WebGPU");
  let adapter = await gpu.requestAdapter(options);
  if (!adapter) {
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
    adapter = await gpu.requestAdapter(options);
  }
  if (!adapter) throw Error("No compatible WebGPU adapter");
  const timestamps = gpuTiming && adapter.features.has("timestamp-query");
  const device = await adapter.requestDevice(
    timestamps ? { requiredFeatures: ["timestamp-query"] } : undefined,
  );
  const format = gpu.getPreferredCanvasFormat();
  context.configure({
    device,
    format,
    usage:
      GPUTextureUsage.RENDER_ATTACHMENT |
      GPUTextureUsage.COPY_SRC |
      GPUTextureUsage.TEXTURE_BINDING,
  });
  const status: "not-requested" | "available" | "unsupported" = !gpuTiming
    ? "not-requested"
    : timestamps
      ? "available"
      : "unsupported";
  return Object.assign(surface(canvas, context, device, format), { gpuTiming: status });
}

function surface(
  canvas: Canvas,
  context: GPUCanvasContext,
  device: GPUDevice,
  format: GPUTextureFormat,
) {
  let frame = 0;
  let destroyed = false;
  let lost = false;
  const { validate, shader, snapshot } = diagnostics(
    device,
    () => frame,
    () => {
      lost = true;
    },
  );

  function submit(draw: Draw) {
    if (lost) throw Error("GPU device lost, recreate the surface");
    if (destroyed) throw Error("GPU surface is destroyed");
    const texture = context.getCurrentTexture();
    frame++;
    const after: (() => void)[] = [];
    submitCommands(
      device,
      (encoder) =>
        draw({
          encoder,
          view: texture.createView(),
          width: texture.width,
          height: texture.height,
          frame,
          afterSubmit(callback) {
            after.push(callback);
          },
        }),
      `Frame ${frame}`,
    );
    notify(after);
    return texture;
  }

  function resize(width: number, height: number, pixelRatio = 1) {
    const limit = device.limits.maxTextureDimension2D;
    const pixels = (n: number) => Math.max(1, Math.min(Math.round(n * pixelRatio), limit));
    if (![width, height, pixelRatio].every((v) => Number.isFinite(v) && v > 0))
      throw RangeError("Invalid surface size");
    if (canvas.width !== pixels(width)) canvas.width = pixels(width);
    if (canvas.height !== pixels(height)) canvas.height = pixels(height);
  }

  return {
    device,
    format,
    resize,
    validate,
    shader,
    frame: submit,
    capture: (draw: Draw) => readPixels(device, submit(draw)),
    inspect: () => ({
      frame,
      width: canvas.width,
      height: canvas.height,
      format,
      destroyed,
      lost,
      issues: snapshot(),
      adapter: device.adapterInfo.vendor,
      architecture: device.adapterInfo.architecture,
    }),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      context.unconfigure();
      device.destroy();
    },
  };
}
export type Surface = Awaited<ReturnType<typeof openGPU>>;
