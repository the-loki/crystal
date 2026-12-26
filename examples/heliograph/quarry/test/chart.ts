import { camera } from "@crystal/geometry";
import { openGPU } from "@crystal/gpu";
import { Renderer } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { createQuarry, quarryHeight, quarrySite, quarrySurfaceWGSL } from "../index.ts";

export async function verify() {
  const scope = new ResourceScope();
  try {
    const gpu = scope.own(await openGPU(new OffscreenCanvas(512, 512)));
    gpu.device.pushErrorScope("validation");
    const renderer = scope.own(
      new Renderer(gpu.device, gpu.format, { surfaceWGSL: quarrySurfaceWGSL, shadowSize: 4 }),
    );
    const pit = scope.own(createQuarry(renderer, quarryHeight));
    const [x, y, z] = quarrySite;
    const eye = [x, y + 137, z] as const;
    const lens = camera({
      position: eye,
      target: quarrySite,
      up: [0, 0, 1],
      aspect: 1,
      fovY: 1.08,
      near: 1,
      far: 7000,
    });
    async function scan(active: number) {
      const { data } = await gpu.capture(({ encoder, view, width, height }) => {
        renderer.render(encoder, view, {
          width,
          height,
          msaa: false,
          shadows: false,
          camera: lens,
          environment: {
            exposure: 0.4,
            ambient: [0.04, 0.04, 0.04],
            sunColor: [0, 0, 0],
            skyTop: [0, 0, 0],
            skyHorizon: [0, 0, 0],
            fogDensity: 0,
          },
          batches: pit.update(eye, 8.25, active),
        });
      });
      return data;
    }
    const ready = await scan(0),
      active = await scan(1);
    const failure = await gpu.device.popErrorScope();
    if (failure) throw Error(failure.message);
    let switched = 0;
    for (let i = 0; i < ready.length; i += 4) {
      if (active[i + 2] > ready[i + 2] + 50 && ready[i] > active[i] + 25) switched++;
    }
    if (switched < 2000)
      throw Error(`Expected amber to blue scan lights, changed ${switched} pixels`);
    pit.destroy();
    if (pit.inspect().bytes !== 0) throw Error("Quarry buffers remain accounted after release");
  } finally {
    scope.destroy();
  }
}
