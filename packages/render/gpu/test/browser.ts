import { type GPUFrame, onFrameAbort, openGPU, submitCommands } from "@crystal/gpu";

function paint({ view, encoder }: GPUFrame) {
  encoder
    .beginRenderPass({
      colorAttachments: [
        {
          view,
          clearValue: [191 / 255, 64 / 255, 128 / 255, 1],
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    })
    .end();
}

export async function checkSurface() {
  const canvas = document.createElement("canvas");
  const gpu = await openGPU(canvas);
  try {
    gpu.resize(65, 7);
    gpu.frame(paint);
    const { width, height, data } = await gpu.capture(paint);
    if (width !== 65 || height !== 7 || data.length !== 65 * 7 * 4)
      throw Error("Unaligned capture size");
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] !== 191 || data[i + 1] !== 64 || data[i + 2] !== 128 || data[i + 3] !== 255)
        throw Error(`Bad pixel ${data.slice(i, i + 4)}`);
    }
    if (gpu.inspect().frame !== 2) throw Error("Missing frame number");
  } finally {
    gpu.destroy();
  }
  let rejected = false;
  try {
    gpu.frame(paint);
  } catch {
    rejected = true;
  }
  if (!rejected) throw Error("Rendering continued after destruction");
}

export async function checkDiagnostics() {
  const gpu = await openGPU(new OffscreenCanvas(4, 4));
  try {
    let message = "";
    try {
      await gpu.shader("Broken fragment", "@fragment fn bad(@location(0) x:missingType){}");
    } catch (error) {
      message = String(error);
    }
    if (!message.includes("Broken fragment") || !message.includes("1:"))
      throw Error(`Missing source location ${message}`);
    let invalid = false;
    try {
      await gpu.validate("mesh allocation", () => gpu.device.createBuffer({ size: 32, usage: 0 }));
    } catch (error) {
      invalid = String(error).includes("mesh allocation");
    }
    if (!invalid || gpu.inspect().issues.length !== 2)
      throw Error("Missing labelled GPU diagnostics");
    const ok = await gpu.validate("good", () => 42);
    if (ok !== 42) throw Error("Leaked validation scope");
  } finally {
    gpu.destroy();
  }
}

export async function checkDeviceStartup() {
  const gpu = navigator.gpu;
  let attempts = 0;
  const original = gpu.requestAdapter.bind(gpu);
  Object.defineProperty(gpu, "requestAdapter", {
    configurable: true,
    value: async (options: GPURequestAdapterOptions) => {
      attempts++;
      if (attempts === 1) return null;
      const adapter = await original(options);
      if (adapter) Object.defineProperty(adapter, "features", { value: new Set() });
      return adapter;
    },
  });
  try {
    const surface = await openGPU(new OffscreenCanvas(2, 2), { gpuTiming: true });
    surface.destroy();
    if (attempts !== 2) throw Error("Transient adapter failure was not handled");
    if (surface.gpuTiming !== "unsupported")
      throw Error("Missing fallback for adapters without timestamps");
  } finally {
    Reflect.deleteProperty(gpu, "requestAdapter");
  }
}

export async function checkOptionalTimestamps() {
  const canvas = new OffscreenCanvas(4, 4);
  const normal = await openGPU(canvas);
  try {
    if (normal.gpuTiming !== "not-requested" || normal.device.features.has("timestamp-query"))
      throw Error("Timestamp feature requested by default");
  } finally {
    normal.destroy();
  }
  const timed = await openGPU(canvas, { gpuTiming: true });
  try {
    const supported = timed.device.features.has("timestamp-query");
    if (timed.gpuTiming !== (supported ? "available" : "unsupported"))
      throw Error("Incorrect timestamp feature status");
    timed.frame(paint);
  } finally {
    timed.destroy();
  }
}

export async function checkFrameAbort() {
  const surface = await openGPU(new OffscreenCanvas(7, 5));
  const calls: string[] = [];
  const reason = Error("Draw canceled");
  try {
    try {
      surface.frame((frame) => {
        onFrameAbort(frame.encoder, () => calls.push("cancel"));
        frame.afterSubmit(() => calls.push("unexpected"));
        paint(frame);
        throw reason;
      });
    } catch (error) {
      if (error !== reason) throw error;
    }
    try {
      surface.frame((frame) => {
        onFrameAbort(frame.encoder, () => calls.push("unexpected"));
        frame.afterSubmit(() => {
          calls.push("first");
          throw reason;
        });
        frame.afterSubmit(() => calls.push("second"));
        paint(frame);
      });
    } catch (error) {
      if (error !== reason) throw error;
    }
    try {
      submitCommands(surface.device, (encoder) => {
        onFrameAbort(encoder, () => calls.push("raw"));
        throw reason;
      });
    } catch (error) {
      if (error !== reason) throw error;
    }
    if (calls.join() !== "cancel,first,second,raw")
      throw Error(`Incorrect callback order ${calls}`);
    const pixels = await surface.capture(paint);
    if (pixels.data[0] !== 191) throw Error("Surface did not recover from an interrupted frame");
  } finally {
    surface.destroy();
  }
}
