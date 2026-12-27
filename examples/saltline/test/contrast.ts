import { camera, surface, transform } from "@crystal/geometry";
import { type openGPU, readPixels, submitCommands } from "@crystal/gpu";
import type { SceneView } from "@crystal/view";
import { gateFace } from "../gates.ts";

type GPU = Awaited<ReturnType<typeof openGPU>>;

export async function gateContrast(gpu: GPU, view: SceneView) {
  const { device } = gpu;
  const size = 512;
  const target = device.createTexture({
    size: [size, size],
    format: "rgba8unorm",
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  try {
    for (const variant of [10, 9]) {
      const icon = variant === 10;
      const chart = icon ? gateFace() : surface(1, 1, (u, v) => [(v - 0.5) * 4.1, u * 4.73, 0]);
      const mesh = view.renderer.createMesh(chart);
      const pbr = view.renderer.createMaterial({ variant });
      try {
        for (const sky of [3, 0]) {
          const skyLight = [sky, sky, sky] as const;
          await gpu.validate("Boost gate contrast", () =>
            submitCommands(device, (encoder) =>
              view.render(encoder, target.createView(), {
                width: size,
                height: size,
                time: 1.6,
                msaa: false,
                shadows: false,
                camera: camera({
                  position: [0, 2.365, -2.56],
                  target: [0, 2.365, 0],
                  aspect: 1,
                  fovY: Math.PI / 2,
                }),
                environment: {
                  ambient: [0, 0, 0],
                  sunColor: [0, 0, 0],
                  skyTop: skyLight,
                  skyHorizon: skyLight,
                  fogDensity: 0,
                },
                batches: [
                  {
                    mesh,
                    pbr,
                    transparent: "foreground",
                    surface: "custom",
                    instances: [{ model: transform(), parameter: 1 }],
                  },
                ],
              }),
            ),
          );
          const { data } = await readPixels(device, target);
          let bright = 0,
            ink = 0;
          for (let y = icon ? 130 : 80; y < (icon ? 237 : 440); y++) {
            for (let x = icon ? 180 : 91; x < (icon ? 332 : 421); x++) {
              const i = (y * size + x) * 4;
              if (data[i + 1] > 195 && data[i + 2] < 130) bright++;
              if (data[i + 1] < 130 && data[i + 2] < 155) ink++;
            }
          }
          if (sky && (data[1] < 210 || ink < (icon ? 3500 : 8500)))
            throw Error(
              `Unreadable against the sun: ${variant} ${ink} dark pixels against ${data[1]}`,
            );
          if (!sky && bright < (icon ? 1400 : 10500))
            throw Error(`Lost gate silhouette in shade: ${variant} ${bright} bright pixels`);
        }
      } finally {
        mesh.destroy();
        pbr.destroy();
      }
    }
  } finally {
    target.destroy();
  }
}
