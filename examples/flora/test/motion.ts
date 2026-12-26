import { createGrove, floraSurfaceWGSL } from "@crystal/flora";
import { camera } from "@crystal/geometry";
import { readPixels, submitCommands } from "@crystal/gpu";
import { Renderer } from "@crystal/renderer";

const width = 448,
  height = 320;
const views = [
  { name: "lavender", offset: 20, y: 0.29, z: 939, step: 0.0036, minEdges: 3500, limit: 750 },
  { name: "bark", offset: 0, y: 2, z: 940, step: 0.0055, minEdges: 900, limit: 75 },
  { name: "crown", offset: 0, y: 6, z: 943, step: 0.0033, minEdges: 12000, limit: 300 },
];

export async function checkPlantMotion(device: GPUDevice) {
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [width, height],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const renderer = new Renderer(device, "rgba8unorm", {
    invertedDepth: true,
    surfaceWGSL: floraSurfaceWGSL,
    shadowSize: 8,
  });
  const grove = createGrove(
    renderer,
    [
      { kind: "palm", height: 8, position: [0, 0, 935] },
      { kind: "lavender", height: 0.64, position: [20, 0, 935] },
      { kind: "lavender", height: 0.73, position: [18.95, 0, 935], yaw: 1.96 },
      { kind: "lavender", height: 0.56, position: [21.05, 0, 935], yaw: 0.43 },
    ],
    { device, wind: 0.61, seed: 15 },
  );
  async function frame(index: number, view: (typeof views)[number]) {
    const { offset, step, y, z } = view;
    const x = offset + index * step;
    const eye = camera({
      position: [x, y, z],
      target: [x, y, 935],
      aspect: width / height,
      fovY: 0.54,
      invertedDepth: true,
    });
    submitCommands(device, (encoder) =>
      renderer.render(encoder, target.createView(), {
        width,
        height,
        camera: eye,
        msaa: false,
        shadows: false,
        time: 22.5,
        batches: grove.update(eye.position, 22.5),
        environment: {
          sunColor: [5, 4, 3],
          sunDirection: [0.87, 0.32, 0.19],
          ambient: [0.26, 0.31, 0.33],
          fogDensity: 0,
        },
      }),
    );
    return (await readPixels(device, target)).data;
  }
  try {
    for (const view of views) {
      // Hold wind and lighting fixed. Track repeated green-channel reversals,
      // allowing a leaf edge to cross a pixel during the subpixel translation.
      const pixels = width * height;
      const flips = new Uint8Array(pixels),
        previous = new Int16Array(pixels);
      let last = await frame(0, view);
      const still = await frame(0, view);
      if (!still.every((v, i) => v === last[i])) throw Error("Frozen foliage changed");
      let edges = 0;
      for (let j = 1; j < pixels; j++)
        if (j % width && Math.abs(last[j * 4 + 1] - last[j * 4 - 3]) > 14) edges++;
      for (let i = 1; i <= 15; i++) {
        const data = await frame(i, view);
        for (let j = 0; j < pixels; j++) {
          const delta = data[j * 4 + 1] - last[j * 4 + 1];
          if (delta * previous[j] < 0 && Math.abs(delta) >= 18 && Math.abs(previous[j]) >= 18)
            flips[j]++;
          previous[j] = delta;
        }
        last = data;
      }
      const unstable = flips.filter((n) => n >= 3).length;
      if (edges < view.minEdges || unstable > view.limit)
        throw Error(
          `${view.name} has ${edges} sharp edges and ${unstable} repeatedly alternating pixels`,
        );
    }
  } finally {
    grove.destroy();
    renderer.destroy();
    target.destroy();
  }
}
