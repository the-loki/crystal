import { camera, surface, transform } from "@crystal/geometry";
import { openGPU } from "@crystal/gpu";
import { type Batch, Renderer } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { createPort, portSite, portSurfaceWGSL } from "../index.ts";

export async function verify() {
  const scope = new ResourceScope();
  try {
    const gpu = scope.own(await openGPU(new OffscreenCanvas(512, 512)));
    gpu.device.pushErrorScope("validation");
    const renderer = scope.own(
      new Renderer(gpu.device, gpu.format, { surfaceWGSL: portSurfaceWGSL, shadowSize: 4 }),
    );
    const pad = scope.own(createPort(renderer, () => 512));
    const [x, y, z] = portSite;
    const eye = [x, y + 18, z] as const;
    const lens = camera({
      position: eye,
      target: portSite,
      up: [0, 0, 1],
      aspect: 1,
      fovY: 1.08,
      near: 1,
      far: 7000,
    });
    async function scan(camera: typeof lens, batches: readonly Batch[]) {
      const { data } = await gpu.capture(({ encoder, view, width, height }) => {
        renderer.render(encoder, view, {
          width,
          height,
          msaa: false,
          shadows: false,
          camera,
          environment: {
            exposure: 0.4,
            ambient: [0.04, 0.04, 0.04],
            sunColor: [0, 0, 0],
            skyTop: [0, 0, 0],
            skyHorizon: [0, 0, 0],
            fogDensity: 0,
          },
          batches,
        });
      });
      return data;
    }
    const ready = await scan(lens, pad.update(eye, 8.25, 0, [x, y + 2, z], 0)),
      throttle = await scan(lens, pad.update(eye, 8.25, 0, [x, y + 2, z], 1));
    const glass = scope.own(renderer.createMaterial({ variant: 1600 }));
    const target = [x - 31.72, y + 2.58, z - 42.631] as const;
    const windowView = camera({
      position: [target[0] + 2, target[1], target[2] + 2],
      target,
      aspect: 1,
      fovY: 0.667,
      near: 0.1,
      far: 500,
    });
    // An imperceptible difference between the X and Z normals of a 45° bevel
    // must not move the windows or flip the direction of the facade texture.
    function pane(tilt: number) {
      const plane = surface(
        1,
        1,
        (u, v) => [2 * u - 1, 2 * v - 1, 1 - 2 * u],
        [0.026, 0.112, 0.147, 0.4],
        () => [1 + tilt, 0, 1],
      );
      const mesh = scope.own(renderer.createMesh(plane));
      return scan(windowView, [
        { mesh, pbr: glass, surface: "custom", instances: [{ model: transform(target) }] },
      ]);
    }
    const left = await pane(-0.0001),
      right = await pane(0.0001);
    let unstable = 0,
      low = 255,
      high = 0;
    for (let i = 0; i < left.length; i += 4) {
      low = Math.min(low, left[i]);
      high = Math.max(high, left[i]);
      if (Math.abs(left[i] - right[i]) > 4) unstable++;
    }
    if (high - low < 20) throw Error("Expected a lit facade with visible window mullions");
    if (unstable > 16) throw Error(`Facade changed projection on ${unstable} pixels`);
    const failure = await gpu.device.popErrorScope();
    if (failure) throw Error(failure.message);
    let switched = 0;
    for (let i = 0; i < ready.length; i += 4) {
      if (throttle[i + 2] > ready[i + 2] + 50 && ready[i] > throttle[i] + 25) switched++;
    }
    if (switched < 550)
      throw Error(`Expected amber to blue landing lights, changed ${switched} pixels`);
    pad.destroy();
    if (pad.inspect().bytes !== 0) throw Error("Port buffers remain accounted after release");
  } finally {
    scope.destroy();
  }
}
