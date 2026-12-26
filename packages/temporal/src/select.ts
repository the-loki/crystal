export type Provider = "fsr" | "dlss" | "xess";
export type Backend = "d3d12" | "vulkan";
export interface Size {
  width: number;
  height: number;
}
export interface Mode {
  quality: string;
  render: Size;
  output: Size;
}
export type Probe =
  | { supported: true; version: string; modes: readonly Mode[] }
  | { supported: false; reason: string };
export interface NativeDevice {
  id: string;
  api: Backend;
  providers: Partial<Record<Provider, Probe>>;
}
export interface Selected {
  available: true;
  provider: Provider;
  device: string;
  api: Backend;
  version: string;
  modes: readonly Mode[];
}
export type Selection = Selected | { available: false; reasons: string[] };

function validMode({ quality, render, output }: Mode, provider: Provider) {
  const dims = [render.width, render.height, output.width, output.height];
  return (
    quality.trim() !== "" &&
    dims.every((n) => Number.isSafeInteger(n) && n > 0 && n <= 0xffffffff) &&
    render.width <= output.width &&
    render.height <= output.height &&
    (provider !== "xess" || render.width * output.height === render.height * output.width)
  );
}

export function selectTemporal(
  device: NativeDevice | { api: "webgpu" },
  order: readonly Provider[],
): Selection {
  if (device.api === "webgpu")
    return { available: false, reasons: ["WebGPU has no standard native resource handles"] };
  if (!device.id.trim() || !["vulkan", "d3d12"].includes(device.api))
    return { available: false, reasons: ["Invalid native device"] };
  const reasons: string[] = [];
  for (const provider of order) {
    const result = device.providers[provider];
    if (!result?.supported) {
      reasons.push(`${provider}: ${result?.reason ?? "not probed"}`);
      continue;
    }
    const modes = result.modes.filter((mode) => validMode(mode, provider));
    if (!modes.length || !result.version.trim()) {
      reasons.push(`${provider}: missing SDK version or valid mode`);
      continue;
    }
    return {
      available: true,
      device: device.id,
      api: device.api,
      provider,
      version: result.version,
      modes,
    };
  }
  return { available: false, reasons: reasons.length ? reasons : ["No provider requested"] };
}
