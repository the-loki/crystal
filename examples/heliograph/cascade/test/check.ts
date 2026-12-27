import { camera, plane, transform } from "@crystal/geometry";
import { type Batch, Renderer, type Vec3, worldNoiseWGSL } from "@crystal/renderer";
import { Memory, ResourceScope } from "@crystal/resources";
import { heightmap } from "@crystal/streaming/clipmap";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { cascadeSurfaceWGSL, createCascade } from "../index.ts";

const width = 640,
  height = 384;
const point: Vec3 = [0, 8, 0];

function lab(device: GPUDevice, memory: Memory) {
  return ResourceScope.build((scope) => {
    const renderer = scope.own(
      new Renderer(device, "rgba8unorm", {
        shadowSize: 8,
        memory,
        surfaceWGSL: () => ({ functions: worldNoiseWGSL, body: cascadeSurfaceWGSL }),
      }),
    );
    const film = scope.own(
      device.createTexture({
        size: [width, height],
        format: "rgba8unorm",
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
      }),
    );
    const read = scope.own(
      device.createBuffer({
        size: width * height * 4,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      }),
    );
    const spray = plane(),
      v = spray.vertices;
    for (let i = 0; i < v.length; i += 12) {
      v[i + 6] = v[i + 6] * 2 - 1;
      v[i + 7] = v[i + 7] * 2 - 1;
      v.set([1, 0.71, 2, 0.38], i + 8);
    }
    const vapour: Batch = {
      mesh: scope.own(renderer.createMesh(spray)),
      surface: "custom",
      pbr: scope.own(renderer.createMaterial({ variant: 2301 })),
      transparent: true,
      castShadow: false,
      instances: [{ model: transform(point, [Math.PI * 0.5, 0, 0], 12) }],
    };
    async function frame(
      batches: readonly Batch[],
      eye: Vec3,
      target: Vec3,
      fovY: number,
      time: number,
      sun: Vec3,
      color: Vec3,
    ) {
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, film.createView(), {
        width,
        height,
        time,
        batches,
        msaa: false,
        shadows: false,
        camera: camera({
          position: eye,
          target,
          aspect: width / height,
          fovY,
          near: 0.12,
          far: 3200,
        }),
        environment: {
          ambient: [0.22, 0.24, 0.27],
          sunDirection: sun,
          sunColor: color,
          skyTop: [0, 0, 0],
          skyHorizon: [0, 0, 0],
          fogDensity: 0,
        },
      });
      encoder.copyTextureToBuffer({ texture: film }, { buffer: read, bytesPerRow: 4 * width }, [
        width,
        height,
      ]);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const rgb = new Uint8Array(read.getMappedRange().slice(0));
      read.unmap();
      return rgb;
    }
    return { frame, vapour, renderer };
  });
}

async function prism({ frame, vapour }: ReturnType<typeof lab>) {
  async function ratio(angle: number, intensity: number) {
    const a = (angle * Math.PI) / 180;
    const sun: Vec3 = [0.8 * Math.sin(a), 0.6 * Math.sin(a), Math.cos(a)];
    const pixels = await frame([vapour], [0, 8, 19], point, 0.38, 18, sun, [
      intensity,
      intensity,
      intensity,
    ]);
    let r = 0,
      b = 0;
    for (let y = -6; y < 6; y++)
      for (let x = -6; x < 6; x++) {
        const j = 4 * ((y + height / 2) * width + x + width / 2);
        r += pixels[j];
        b += pixels[j + 2];
      }
    if (b < 80) throw Error("No spray in optical test");
    return r / b;
  }
  const outside = await ratio(42, 2.65),
    inside = await ratio(40.1, 2.65);
  if (outside < inside + 0.07)
    throw Error(`No spectral separation in bright spray: ${outside}, ${inside}`);
  const dark = await ratio(42, 0),
    dim = await ratio(40.1, 0);
  if (Math.abs(dark - dim) > 0.018) throw Error("A colored band remains at night");
}

async function repeat({ renderer, frame }: ReturnType<typeof lab>, memory: Memory) {
  const relief = new Uint8Array(await (await fetch("/terrain")).arrayBuffer());
  const field = heightmap({ ...plateau, values: decodeRelief(relief, side) });
  const stage = createCascade(renderer, field.heightAt, memory);
  try {
    const eye: Vec3 = [-10879, 18, 7877],
      look: Vec3 = [-10816, 29, 7900];
    const capture = (time: number) =>
      frame(stage.update(eye, time), eye, look, 0.92, time, [0.12, 0.24, -1], [2.8, 2.6, 2.39]);
    const at = await capture(18),
      later = await capture(18.54),
      again = await capture(18);
    if (!at.every((value, i) => value === again[i]))
      throw Error("Seeking changed the rendered falls");
    let changed = 0;
    for (let i = 0; i < at.length; i += 4) {
      if (Math.abs(at[i] - later[i]) > 15) changed++;
    }
    if (changed < width * height * 0.019) throw Error(`No visible torrent motion: ${changed}`);
    const atLake: Vec3 = [2468, 17, 2852],
      delta: Vec3 = [2499, 6, 2907];
    const brook = (time: number) =>
      frame(
        stage.update(atLake, time),
        atLake,
        delta,
        0.71,
        time,
        [0.12, 0.61, -0.29],
        [2.8, 2.7, 2.46],
      );
    const a = await brook(3.41),
      b = await brook(4.82);
    const replay = await brook(3.41);
    if (!a.every((value, i) => value === replay[i]))
      throw Error("Seeking changed the rendered salt spring");
    let moving = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i + 2] - b[i + 2]) > 7) moving++;
    }
    if (moving < width * height * 0.0034)
      throw Error(`No visible flow at the salt spring: ${moving}`);
  } finally {
    stage.destroy();
  }
}

export async function verify() {
  const request = () => navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  const adapter = (await request()) ?? (await request());
  if (!adapter) throw Error("No WebGPU adapter");
  const device = await adapter.requestDevice();
  try {
    device.pushErrorScope("validation");
    const memory = new Memory(),
      test = lab(device, memory);
    try {
      await prism(test);
      await repeat(test, memory);
    } finally {
      test.destroy();
    }
    await device.queue.onSubmittedWorkDone();
    const error = await device.popErrorScope();
    if (error) throw Error(error.message);
    if (memory.status().count) throw Error("Cascade resources remained live");
  } finally {
    device.destroy();
  }
}
