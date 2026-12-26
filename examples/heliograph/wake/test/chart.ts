import { camera, transform, type Vec3 } from "@crystal/geometry";
import { openGPU } from "@crystal/gpu";
import { Renderer, worldNoiseWGSL } from "@crystal/renderer";
import { Memory, ResourceScope } from "@crystal/resources";
import { createWake, wakeSurfaceWGSL } from "../index.ts";

export async function verify() {
  const scope = new ResourceScope(),
    memory = new Memory();
  try {
    const gpu = scope.own(await openGPU(new OffscreenCanvas(768, 432)));
    gpu.device.pushErrorScope("validation");
    const renderer = scope.own(
      new Renderer(gpu.device, gpu.format, {
        shadowSize: 4,
        memory,
        surfaceWGSL: () => ({ functions: worldNoiseWGSL, body: wakeSurfaceWGSL }),
      }),
    );
    const wake = scope.own(createWake(renderer, () => -9, memory));
    const eye: Vec3 = [15330, 27, 15120];
    const lens = camera({
      position: eye,
      target: [15330, 6, 15120],
      up: [0, 0, -1],
      aspect: 16 / 9,
      fovY: 1.04,
    });
    async function draw(scan: number, boost: number) {
      const at = (i: number) => {
        const position: Vec3 = [15330, 7, 15116 + (45 - i) * 4];
        return wake.update(
          eye,
          1 + i / 60,
          {
            position,
            model: transform(position, [0, Math.PI, 0]),
            velocity: [0, 0, -240],
            throttle: 0.76,
            hover: 0,
            bank: 0,
            scan,
            boost,
          },
          i === 0,
        );
      };
      for (let i = 0; i < 45; i++) at(i);
      const batches = at(45);
      const { data } = await gpu.capture(({ encoder, view, width, height }) => {
        renderer.render(encoder, view, {
          width,
          height,
          time: 1.75,
          batches,
          msaa: false,
          shadows: false,
          camera: lens,
          environment: {
            exposure: 0.24,
            ambient: [0.38, 0.38, 0.38],
            sunColor: [0, 0, 0],
            skyTop: [0, 0, 0],
            skyHorizon: [0, 0, 0],
            fogDensity: 0,
          },
        });
      });
      return data;
    }
    const idle = await draw(0, 0),
      fast = await draw(0, 1),
      echo = await draw(0.53, 1),
      repeat = await draw(0.53, 1);
    const error = await gpu.device.popErrorScope();
    if (error) throw Error(error.message);
    let hot = 0,
      ring = 0,
      forward = 0,
      core = 0,
      cover = 0;
    for (let j = 0; j < fast.length; j += 4) {
      if (fast[j] > 34 && fast[j + 2] > fast[j] + 12) core++;
      if (fast[j + 2] > 85) cover++;
      if (fast[j + 2] > idle[j + 2] + 15) hot++;
      if (echo[j + 1] > fast[j + 1] + 14) ring++;
      if (fast[j + 2] > 18 && j < 768 * 4 * 80) forward++;
      if (echo[j + 1] !== repeat[j + 1]) throw Error("Wake changed across identical flights");
    }
    if (hot < 260 || ring < 70 || forward > 15 || core < 40 || cover > 7500)
      throw Error(
        `Unexpected wake exposure ${hot} boost pixels, ${ring} scan pixels, ${forward} ahead, ${core} hot cores, ${cover} highlights`,
      );
    wake.destroy();
    renderer.destroy();
    await gpu.device.queue.onSubmittedWorkDone();
  } finally {
    scope.destroy();
  }
  if (memory.status().count !== 0) throw Error("Aircraft effects leaked after disposal");
}
