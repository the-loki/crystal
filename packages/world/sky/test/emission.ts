import { Catalog } from "@crystal/agent";
import { submitCommands } from "@crystal/gpu";
import { Atmosphere, night, type SkyLayer } from "@crystal/sky";
import { skyOperations } from "@crystal/sky/agent";

function check(pass: boolean, why: string) {
  if (!pass) throw Error(why);
}
export function plane(device: GPUDevice): SkyLayer & { destroy(): void } {
  const pixel = device.createTexture({
    format: "rgba8unorm",
    size: [1, 1],
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture({ texture: pixel }, new Uint8Array([128, 255, 64, 255]), {}, [1, 1]);
  return { view: pixel.createView(), destroy: () => pixel.destroy() };
}

export async function checkSkyLayer(device: GPUDevice) {
  const layer = plane(device);
  const sky = new Atmosphere(device, { width: 256, noiseSize: 32, layer });
  const plain = new Atmosphere(device, { width: 256, noiseSize: 32 });
  try {
    async function sample(upper: number, clouds: boolean) {
      submitCommands(device, (encoder) =>
        sky.update(encoder, {
          ...night,
          upper,
          clouds: clouds ? { coverage: 0.63, density: 15, steps: 64 } : false,
        }),
      );
      return (await sky.readPixels()).data;
    }
    for (const clouds of [false, true]) {
      const a = await sample(0, clouds);
      const revision = sky.inspect().atmosphereUpdates;
      const b = await sample(0.5, clouds);
      check(
        sky.inspect().atmosphereUpdates === revision,
        "Radiance invalidated the scattering table",
      );
      let open = 0,
        hidden = 0;
      for (let i = 0; i < a.length; i += 4) {
        check(a[i + 3] === b[i + 3], "Incoming light changed cloud optical depth");
        const row = Math.floor(i / (256 * 4));
        if (row >= 64) {
          check(a[i + 1] === b[i + 1], "The layer fell below the horizon");
          continue;
        }
        if (row >= 57) continue;
        const t = a[i + 3];
        check(
          Math.abs(b[i + 1] - a[i + 1] - t * 0.5) < 0.002,
          "Emission did not follow cloud transmission",
        );
        if (t > 0.96) open++;
        if (t < 0.05) hidden++;
      }
      check(open > 256 && (!clouds || hidden > 50), "Missing clear or cloudy rays");
      const again = await sample(0, clouds);
      check(
        again.every((p, i) => p === a[i]),
        "Stale emission remained in the sky",
      );
    }
    let caught = false;
    try {
      plain.update(device.createCommandEncoder(), { upper: 1 });
    } catch (e) {
      caught = e instanceof RangeError;
    }
    check(caught, "A layer without a source was accepted");
    const camera = { upper: 0 };
    const ops = new Catalog();
    ops.install(skyOperations(sky, "test", (o) => Object.assign(camera, o)));
    let changed = false;
    ops.install(
      skyOperations(plain, "base", () => {
        changed = true;
      }),
    );
    const client = ops.connect(["write"]);
    check(
      !(await client.invoke("base.set", { upper: 1 })).ok && !changed,
      "Scheduled emission with no available layer",
    );
    check((await client.invoke("base.set", { upper: 0 })).ok, "Could not disable a missing layer");
    const result = await client.invoke("test.set", { upper: 1.5 });
    check(result.ok && camera.upper === 1.5, "The agent could not control upper-sky radiance");
  } finally {
    sky.destroy();
    plain.destroy();
    layer.destroy();
  }
}
