import { type Memory, ResourceScope } from "@crystal/resources";
import type { TerrainField } from "./clipmap.ts";

export interface HeightGrid {
  /** Row-major metres, columns follow +X and rows follow +Z. Kept by reference. */
  readonly values: Float32Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
  readonly spacing: number;
  readonly origin: readonly [number, number];
}

function sampler(pitch: number, x: number, z: number) {
  return /* wgsl */ `
@group(1) @binding(0) var elevations:texture_2d<f32>;
const origin=vec2f(${x},${z});
const cellSize:f32=${pitch};
fn altitude(xz:vec2f)->f32 {
  let last=vec2i(textureDimensions(elevations))-vec2i(1);
  let cell=clamp((xz-origin)/cellSize,vec2f(0.),vec2f(last));
  let lo=vec2i(cell);
  let hi=min(last,lo+vec2i(1));
  let w=fract(cell);
  let a=mix(textureLoad(elevations,lo,0).x,textureLoad(elevations,vec2i(hi.x,lo.y),0).x,w.x);
  let b=mix(textureLoad(elevations,vec2i(lo.x,hi.y),0).x,textureLoad(elevations,hi,0).x,w.x);
  return mix(a,b,w.y);
}
fn terrain(xz:vec2f, pitch:f32)->TerrainPoint {
  let d=max(cellSize*0.5,pitch);
  let dx=vec2f(d,0.);
  let dy=dx.yx;
  let n=normalize(vec3f(altitude(xz-dx)-altitude(xz+dx),2.*d,altitude(xz-dy)-altitude(xz+dy)));
  let span=vec2f(textureDimensions(elevations)-vec2u(1))*cellSize;
  return TerrainPoint(altitude(xz),n,(xz-origin)/span,vec3f(1.));
}`;
}

function bind(device: GPUDevice, texture: GPUTexture) {
  const layout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.COMPUTE,
        texture: { sampleType: "unfilterable-float" },
      },
    ],
  });
  return {
    layout,
    group: device.createBindGroup({
      layout,
      entries: [{ binding: 0, resource: texture.createView() }],
    }),
  };
}

function validate({ width, height, values, origin, spacing }: HeightGrid) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 2 ||
    height < 2 ||
    !(values instanceof Float32Array) ||
    !(values.buffer instanceof ArrayBuffer) ||
    values.length !== width * height
  )
    throw RangeError("Expected a dense elevation grid");
  if (
    !origin.every((n) => Number.isFinite(Math.fround(n))) ||
    !(spacing >= 2 ** -30 && spacing <= 2 ** 24)
  )
    throw RangeError("Invalid terrain coordinates");
  let min = Infinity,
    max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const y = values[i];
    min = Math.min(min, y);
    max = Math.max(max, y);
  }
  if (!Number.isFinite(min) || !Number.isFinite(max))
    throw RangeError("Expected finite elevations");
  return [min, max] as const;
}

/** Sample one immutable set of heights from fixed-step gameplay and the GPU terrain. */
export function heightmap(grid: HeightGrid) {
  const bounds = validate(grid);
  const { width, height, values } = grid;
  const [ox, oz] = grid.origin.map(Math.fround);
  const spacing = Math.fround(grid.spacing);
  function heightAt(x: number, z: number) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) throw RangeError("Invalid sample position");
    const u = Math.max(0, Math.min(width - 1, (x - ox) / spacing));
    const v = Math.max(0, Math.min(height - 1, (z - oz) / spacing));
    const i = Math.min(width - 2, Math.floor(u)),
      j = Math.min(height - 2, Math.floor(v));
    const a = j * width + i,
      b = a + width;
    const l = values[a] + (u - i) * (values[a + 1] - values[a]);
    const r = values[b] + (u - i) * (values[b + 1] - values[b]);
    return l + (v - j) * (r - l);
  }
  function upload(device: GPUDevice, memory?: Memory): TerrainField & { destroy(): void } {
    if (
      Math.max(width, height) > device.limits.maxTextureDimension2D ||
      values.length !== width * height
    )
      throw RangeError("Elevation data does not fit a device texture");
    return ResourceScope.build((scope) => {
      const ticket = memory?.reserve("Terrain elevations", { vram: values.byteLength });
      if (ticket) scope.defer(() => ticket.release(device.queue.onSubmittedWorkDone()));
      const size = { width, height };
      const texture = scope.own(
        device.createTexture({
          label: "Terrain elevations",
          size,
          format: "r32float",
          usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
        }),
      );
      device.queue.writeTexture({ texture }, values, { bytesPerRow: width * 4 }, size);
      return { bounds, binding: bind(device, texture), wgsl: sampler(spacing, ox, oz) };
    });
  }
  return { heightAt, bounds, upload };
}
