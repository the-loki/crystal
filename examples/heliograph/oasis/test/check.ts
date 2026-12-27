import { camera } from "@crystal/geometry";
import { type Batch, Renderer, type Vec3, worldNoiseWGSL } from "@crystal/renderer";
import { Memory, ResourceScope } from "@crystal/resources";
import { heightmap } from "@crystal/streaming/clipmap";
import { rainRipplesWGSL, waterWGSL } from "@crystal/water";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { createOasis, oasisSurfaceWGSL } from "../index.ts";
import { createWetland } from "../placement.ts";

const width = 640,
  height = 384;

function lab(device: GPUDevice, memory: Memory) {
  return ResourceScope.build((scope) => {
    const renderer = scope.own(
      new Renderer(device, "rgba8unorm", {
        shadowSize: 8,
        memory,
        surfaceWGSL: () => ({
          functions: worldNoiseWGSL + waterWGSL + rainRipplesWGSL,
          body: oasisSurfaceWGSL,
        }),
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
          far: 16000,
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
    return { frame, renderer };
  });
}

async function replay({ renderer, frame }: ReturnType<typeof lab>, memory: Memory) {
  const data = new Uint8Array(await (await fetch("/terrain")).arrayBuffer());
  const terrain = heightmap({ ...plateau, values: decodeRelief(data, side) });
  const scope = new ResourceScope();
  try {
    const marsh = scope.own(createWetland(terrain.heightAt, memory));
    const stage = scope.own(createOasis(renderer, marsh, memory));
    const sun: Vec3 = [0.12, 0.71, -0.86],
      day: Vec3 = [3.38, 3.17, 3.07];
    const shoot = (eye: Vec3, at: Vec3, t: number, light = day) =>
      frame(stage.update(eye, t), eye, at, 0.837, t, sun, light);
    const eye: Vec3 = [5150, 98, 10912],
      aim: Vec3 = [5272, 68, 10872];
    const a = await shoot(eye, aim, 18);
    const b = await shoot(eye, aim, 18.413);
    const c = await shoot([7891, 181, 11132], [7985, 65, 11006], 7.5);
    const night = await shoot(eye, aim, 18, [0, 0, 0]);
    const again = await shoot(eye, aim, 18);
    if (!a.every((x, i) => x === again[i])) throw Error("Oasis seek diverged");
    const low: Vec3 = [6032, 72.7, 11869];
    const reeds: Vec3 = [6020, 70.5, 11849];
    const canopy = (craft?: Vec3) =>
      frame(stage.update(low, 21, craft, 0.78), low, reeds, 0.84, 21, sun, day);
    const rest = await canopy();
    const gust = await canopy([6024, 72.5, 11856]);
    const clear = await canopy();
    if (!rest.every((a, i) => a === clear[i])) throw Error("Late vegetation draw reused downwash");
    let bent = 0;
    for (let i = 0; i < rest.length; i += 4) if (Math.abs(rest[i + 1] - gust[i + 1]) > 7) bent++;
    if (bent < 0.012 * width * height) throw Error(`Sparse low pass response: ${bent}`);
    async function takeoff(t: number) {
      const eye: Vec3 = [6039.16, 73.93, 11890.07],
        look: Vec3 = [6028.25, 69.91, 11863.93];
      const rows = stage.update(eye, t, [6024, 87, 11810]).filter((r) => {
        const id = String(r.instances[0]?.motionId);
        return (
          id.startsWith("oasis/bird/") ||
          id.startsWith("oasis/ripple/") ||
          id === "oasis/necks" ||
          id === "oasis/treads"
        );
      });
      return frame(rows, eye, look, 0.722, t, sun, day);
    }
    const first = await takeoff(19);
    const raised = await takeoff(20.017);
    const repeated = await takeoff(20.017);
    const rewind = await takeoff(19);
    let moved = 0;
    for (let i = 0; i < first.length; i += 4) {
      if (first[i] !== rewind[i] || raised[i] !== repeated[i])
        throw Error("Bird pose lost on seek");
      if (Math.abs(first[i] - raised[i]) > 5) moved++;
    }
    if (moved < 294) throw Error(`Sparse launch pixels: ${moved}`);
    let blue = 0,
      red = 0,
      dynamic = 0,
      lit = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 1] > a[i] + 6) blue++;
      if (c[i] > c[i + 1] + 7) red++;
      if (Math.abs(a[i] - b[i]) > 1 || Math.abs(a[i + 1] - b[i + 1]) > 1) dynamic++;
      if (a[i + 1] > night[i + 1] + 5) lit++;
    }
    const count = width * height;
    if (blue < 0.05 * count || red < 0.05 * count || dynamic < 0.001 * count || lit < 0.1 * count)
      throw Error(JSON.stringify({ blue, red, dynamic, lit }));
  } finally {
    scope.destroy();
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
      await replay(test, memory);
    } finally {
      test.destroy();
    }
    await device.queue.onSubmittedWorkDone();
    const error = await device.popErrorScope();
    if (error) throw Error(error.message);
    if (memory.status().count) throw Error("Oasis resources remained live");
  } finally {
    device.destroy();
  }
}
