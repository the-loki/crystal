import { type Memory, type TextureSize, textureBytes } from "@crystal/resources";
import type { RenderPlan } from "./index.ts";

export interface GraphTexture extends TextureSize {
  usage?: GPUTextureUsageFlags;
  viewFormats?: readonly GPUTextureFormat[];
}

function descriptor(item: GraphTexture) {
  const {
    width,
    height,
    format,
    dimension = "2d",
    depthOrArrayLayers = 1,
    mipLevelCount = 1,
    sampleCount = 1,
    usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    viewFormats = [],
  } = item;
  return {
    format,
    dimension,
    size: [width, height, depthOrArrayLayers],
    usage,
    sampleCount,
    mipLevelCount,
    viewFormats: [...viewFormats],
  };
}

function validate(device: GPUDevice, spec: GraphTexture) {
  const {
    size: [width, height, layers],
    dimension,
    usage,
    sampleCount,
    mipLevelCount,
  } = descriptor(spec);
  const limits = device.limits;
  const limit =
    dimension === "1d"
      ? limits.maxTextureDimension1D
      : dimension === "3d"
        ? limits.maxTextureDimension3D
        : limits.maxTextureDimension2D;
  if (
    width > limit ||
    height > limit ||
    layers > (dimension === "3d" ? limit : limits.maxTextureArrayLayers) ||
    (dimension === "1d" && (height !== 1 || layers !== 1))
  )
    throw RangeError("Unsupported graph texture dimensions");
  if (!Number.isInteger(usage) || usage < 1 || usage > 31)
    throw RangeError("Invalid graph texture usage");
  if (
    sampleCount !== 1 &&
    (sampleCount !== 4 ||
      dimension !== "2d" ||
      mipLevelCount !== 1 ||
      layers !== 1 ||
      !(usage & GPUTextureUsage.RENDER_ATTACHMENT) ||
      usage & GPUTextureUsage.STORAGE_BINDING)
  )
    throw RangeError("Unsupported graph texture sample count");
  return textureBytes(spec);
}

export function createGraphTextures(
  device: GPUDevice,
  plan: Pick<RenderPlan<never>, "slots">,
  declarations: Readonly<Record<string, GraphTexture>>,
  { memory, label = "Render graph targets" }: { memory?: Memory; label?: string } = {},
) {
  const keys = Object.fromEntries(
    Object.entries(declarations).map(([name, spec]) => [name, JSON.stringify(descriptor(spec))]),
  );
  const slots = plan.slots(keys);
  const physical: string[] = [];
  const byName = new Map<string, number>();
  let vram = 0,
    saved = 0;
  for (const { name, slot } of slots) {
    const bytes = validate(device, declarations[name]);
    if (physical[slot] === undefined) {
      vram += bytes;
      physical[slot] = name;
    } else saved += bytes;
    byName.set(name, slot);
  }
  const textures: GPUTexture[] = [];
  const views = new Map<GPUTexture, GPUTextureView>();
  const allocation = vram ? memory?.reserve(label, { vram }) : undefined;
  let closed = false;

  function destroy() {
    if (closed) return;
    closed = true;
    views.clear();
    const after = textures.length ? device.queue.onSubmittedWorkDone() : undefined;
    for (const texture of textures) texture.destroy();
    textures.length = 0;
    allocation?.release(after);
  }
  try {
    for (const name of physical) {
      textures.push(device.createTexture({ ...descriptor(declarations[name]), label: name }));
    }
  } catch (error) {
    destroy();
    throw error;
  }
  function get(name: string) {
    if (closed) throw Error("Graph textures were destroyed");
    const slot = byName.get(name);
    if (slot === undefined) throw Error(`Inactive graph texture: ${name}`);
    return textures[slot];
  }
  function view(name: string) {
    const texture = get(name);
    const cached = views.get(texture);
    if (cached) return cached;
    const next = texture.createView();
    views.set(texture, next);
    return next;
  }
  function inspect() {
    return { vram, saved, physical: physical.length, slots: slots.map((slot) => ({ ...slot })) };
  }
  return { get, view, inspect, destroy };
}
export type GraphTextures = ReturnType<typeof createGraphTextures>;
