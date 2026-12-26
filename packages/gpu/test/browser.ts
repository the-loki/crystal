import { type GPUFrame, openGPU } from "@crystal/gpu";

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
      return original(options);
    },
  });
  try {
    const surface = await openGPU(new OffscreenCanvas(2, 2));
    surface.destroy();
    if (attempts !== 2) throw Error("Transient adapter failure was not handled");
  } finally {
    Reflect.deleteProperty(gpu, "requestAdapter");
  }
}
