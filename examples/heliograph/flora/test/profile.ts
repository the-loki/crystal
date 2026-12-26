import { camera } from "@crystal/geometry";
import { type GPUFrame, openGPU } from "@crystal/gpu";
import { Renderer, type Vec3, worldNoiseWGSL } from "@crystal/renderer";
import { Memory, ResourceScope } from "@crystal/resources";
import { VirtualShadows } from "@crystal/shadows";
import { withPackedBytes } from "@crystal/streaming";
import { heightmap } from "@crystal/streaming/clipmap";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { allowsRock } from "../../terrain/rocks.ts";
import { survey } from "../../terrain/survey.ts";
import { createFlora, floraSurfaceWGSL } from "../index.ts";

const width = 2560,
  height = 1440;

function clock(device: GPUDevice, scope: ResourceScope) {
  if (!device.features.has("timestamp-query")) return;
  const querySet = scope.own(device.createQuerySet({ count: 2, type: "timestamp" }));
  const resolve = scope.own(
    device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
    }),
  );
  const read = scope.own(
    device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
  );
  return {
    start(encoder: GPUCommandEncoder) {
      encoder
        .beginComputePass({ timestampWrites: { querySet, beginningOfPassWriteIndex: 0 } })
        .end();
    },
    stop(encoder: GPUCommandEncoder) {
      encoder.beginComputePass({ timestampWrites: { querySet, endOfPassWriteIndex: 1 } }).end();
      encoder.resolveQuerySet(querySet, 0, 2, resolve, 0);
      encoder.copyBufferToBuffer(resolve, 0, read, 0, 16);
    },
    async read() {
      await read.mapAsync(GPUMapMode.READ);
      const [a, b] = new BigUint64Array(read.getMappedRange());
      read.unmap();
      return Number(b - a) / 1e6;
    },
  };
}
function report(values: number[]) {
  values.sort((a, b) => a - b);
  return { p50: values[values.length >> 1], p95: values[Math.floor(0.95 * values.length)] };
}

async function scene(memory: Memory) {
  return ResourceScope.load(async (scope) => {
    const surface = scope.own(
      await openGPU(new OffscreenCanvas(width, height), { gpuTiming: true }),
    );
    const { device, format } = surface;
    device.pushErrorScope("validation");
    const timer = clock(device, scope);
    const url = new URL("./basin.bin.gz", document.baseURI);
    const { heightAt } = await withPackedBytes({ ...survey, url }, memory, (bytes) =>
      heightmap({ ...plateau, values: decodeRelief(bytes, side) }),
    );
    const shadow = new VirtualShadows({
      maxLevel: 10,
      pageSize: 256,
      capacity: 96,
      maxWrites: 12,
      snapLevel: 4,
    });
    const renderer = scope.own(
      new Renderer(device, format, {
        memory,
        shadow,
        motion: true,
        surfaceWGSL: () => ({ functions: worldNoiseWGSL, body: floraSurfaceWGSL }),
      }),
    );
    const plants = scope.own(createFlora(renderer, heightAt, allowsRock, memory));
    function draw(eye: Vec3, time: number, resetHistory = false) {
      const view = camera({
        position: eye,
        target: [eye[0] + 15, eye[1] - 12, eye[2] - 52],
        fovY: 1.02,
        aspect: width / height,
        near: 0.29,
        far: 85000,
      });
      return ({ encoder, view: output }: GPUFrame) => {
        const batches = plants.update(eye, time);
        timer?.start(encoder);
        renderer.render(encoder, output, {
          width,
          height,
          batches,
          time,
          camera: view,
          msaa: false,
          resetHistory,
          environment: {
            sunColor: [6.5, 5.75, 4.06],
            sunDirection: [0.12, 0.24, -1],
            shadowCenter: [eye[0], 0, eye[2]],
            shadowRadius: 16384,
          },
        });
        timer?.stop(encoder);
      };
    }
    async function follow(title: string, x: number, y: number, z: number, dz: number) {
      const samples: number[] = [],
        cpu: number[] = [];
      const peak = {
        tiles: 0,
        visible: 0,
        shadows: 0,
        triangles: 0,
        batches: 0,
        ram: 0,
        meshBytes: 0,
      };
      for (let i = -16; i < 80; i++) {
        const k = Math.max(0, i),
          start = performance.now();
        surface.frame(draw([x, y, z + dz * k], 18 + k / 60, i === -16));
        if (i >= 0) cpu.push(performance.now() - start);
        const timing = await timer?.read();
        await shadow.collect();
        if (!timer) await device.queue.onSubmittedWorkDone();
        if (i >= 0 && timing !== undefined) samples.push(timing);
        const state = plants.inspect();
        for (const key of Object.keys(peak) as (keyof typeof peak)[])
          peak[key] = Math.max(peak[key], state[key]);
      }
      return { title, peak, cpu: report(cpu), ...(samples.length && { gpu: report(samples) }) };
    }
    async function still() {
      const shot = (t: number, dx = 0) => surface.capture(draw([-1256 + dx, 22, 4710], t, true));
      function changed(a: Uint8Array, b: Uint8Array) {
        let total = 0;
        for (let i = 1; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 9) total++;
        return total;
      }
      for (let i = 0; i < 14; i++) {
        surface.frame(draw([-1256, 22, 4710], 10, true));
        await shadow.collect();
      }
      const a = await shot(10),
        b = await shot(10),
        c = await shot(11);
      const flips: number[] = [];
      let before = a.data,
        prev = b.data;
      for (let j = 1; j <= 12; j++) {
        const { data } = await shot(10, j * 0.004);
        let total = 0;
        for (let i = 1; i < data.length; i += 4) {
          const left = prev[i] - before[i],
            right = prev[i] - data[i];
          if (Math.min(left, right) > 18 || Math.max(left, right) < -18) total++;
        }
        if (j > 1) flips.push(total);
        before = prev;
        prev = data;
      }
      return {
        frozen: changed(a.data, b.data),
        moving: changed(a.data, c.data),
        flips: report(flips),
      };
    }
    async function finish() {
      const issue = await device.popErrorScope();
      if (issue) throw Error(issue.message);
      if (surface.inspect().issues.length) throw Error(JSON.stringify(surface.inspect().issues));
      plants.destroy();
      renderer.destroy();
      await device.queue.onSubmittedWorkDone();
    }
    return { follow, still, finish, timer: surface.gpuTiming, adapter: surface.inspect().adapter };
  });
}

export async function measure() {
  const memory = new Memory(),
    handle = await scene(memory);
  try {
    const paths = [
      await handle.follow("delta", -1248, 46, 4860, -2.4),
      await handle.follow("juniper", 1120, 1012, 9780, -1.8),
      await handle.follow("wash", 4800, 145, 8795, -4.7),
    ];
    const still = await handle.still();
    await handle.finish();
    const { timer, adapter } = handle;
    handle.destroy();
    const { count: remaining, denied, vram } = memory.status();
    return { width, height, timer, adapter, paths, still, remaining, denied, peakVRAM: vram.peak };
  } finally {
    handle.destroy();
    memory.close();
  }
}
