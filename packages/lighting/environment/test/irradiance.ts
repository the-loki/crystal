import { EnvironmentProbe } from "@crystal/environment";
import { bakeIrradiance, IrradianceVolume } from "@crystal/lights/baked/volume";
import { check, close, room, scene, transform } from "../../lights/test/baked/fixture.ts";

export async function checkIrradianceEnvironment(device: GPUDevice) {
  const panorama = device.createTexture({
    size: [2, 1],
    format: "rgba16float",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: panorama },
    new Float16Array([0, 1, 0.5, 1, 0, 1, 0.5, 1]),
    {},
    [2, 1],
  );
  const sky = new EnvironmentProbe(device, { size: 16, samples: 16 });
  const encoder = device.createCommandEncoder();
  sky.update(encoder, panorama);
  device.queue.submit([encoder.finish()]);
  const volume = new IrradianceVolume(device, { grid: room.grid, capacity: 1 });
  const { draw, destroy, renderer } = scene(device, {
    irradiance: volume,
    indirect: sky,
    surfaceData: true,
  });
  const pbr = renderer.createMaterial({ coat: 0.15 });
  try {
    const base = await draw(0, { pbr });
    check(base[1] > 0.8 && base[2] > 0.4, "No sky on matte material");
    volume.load("red", bakeIrradiance(room));
    const mix = await draw(0, { pbr });
    check(mix[0] > 0.25 && mix[0] < 0.32, "Missing local irradiance with a coated material");
    const dusk = await draw(0, { pbr }, [0, 0, 0], 0.17);
    close(dusk[0], mix[0] * 0.17);
    close(dusk[1], base[1]);
    close(dusk[2], base[2]);
    close(mix[1], base[1]);
    close(mix[2], base[2]);
    const mirror = await draw(0, { pbr, instances: [{ model: transform(0), metallic: 1 }] });
    close(mirror[0], 0);
    check(mirror[1] > 0.8, "Probe replaced IBL specular lighting");
  } finally {
    destroy();
    volume.destroy();
    sky.destroy();
    panorama.destroy();
  }
}
