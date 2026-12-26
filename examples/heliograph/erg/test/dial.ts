import { camera } from "@crystal/geometry";
import { openGPU } from "@crystal/gpu";
import { Renderer } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { createErg, ergSite, ergSurfaceWGSL } from "../index.ts";

export async function verify() {
  const scope = new ResourceScope();
  try {
    const gpu = scope.own(await openGPU(new OffscreenCanvas(512, 512)));
    gpu.device.pushErrorScope("validation");
    const renderer = scope.own(
      new Renderer(gpu.device, gpu.format, { surfaceWGSL: ergSurfaceWGSL, shadowSize: 4 }),
    );
    const station = scope.own(createErg(renderer, () => 71));
    const [x, y, z] = ergSite;
    const eye = [x, y + 67, z] as const;
    const lens = camera({
      position: eye,
      target: ergSite,
      up: [0, 0, 1],
      aspect: 1,
      fovY: 1.08,
      near: 1,
      far: 7000,
    });
    async function scan(reading: number) {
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
          batches: station.update(eye, 8.25, reading, [x, y + 2, z], 0),
        });
      });
      return data;
    }
    const ready = await scan(0),
      reading = await scan(1);
    const failure = await gpu.device.popErrorScope();
    if (failure) throw Error(failure.message);
    let switched = 0;
    for (let i = 0; i < ready.length; i += 4) {
      if (reading[i + 2] > ready[i + 2] + 50 && ready[i] > reading[i] + 25) switched++;
    }
    if (switched < 550) throw Error(`Expected amber to cyan scan ring, changed ${switched} pixels`);
    station.destroy();
    if (station.inspect().bytes !== 0) throw Error("Erg buffers remain accounted after release");
  } finally {
    scope.destroy();
  }
}
