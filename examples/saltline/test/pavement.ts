import { camera, surface, transform } from "@crystal/geometry";
import { openGPU, readPixels, submitCommands } from "@crystal/gpu";
import { SceneView } from "@crystal/view";
import { circuitSurfaceWGSL } from "../circuit.ts";
import { gateSurfaceWGSL } from "../gates.ts";
import { bridge, laneWidth } from "../road.ts";
import { gateContrast } from "./contrast.ts";

function check(value: boolean, why: string) {
  if (!value) throw Error(why);
}
type GPU = Awaited<ReturnType<typeof openGPU>>;

// A top-down 16 m chart isolates material and roughness from the road geometry.
async function chart(gpu: GPU, view: SceneView, start: number, size = 1024) {
  const pixelsPerMetre = size / 16;
  const { device } = gpu;
  const quad = surface(1, 1, (u, v) => [v * 16 - 8, 0, u * 16 - 8]);
  const { vertices } = quad;
  for (let i = 0; i < vertices.length; i += 12) {
    vertices[i + 6] = vertices[i] / laneWidth;
    vertices[i + 7] = -(start + vertices[i + 2] + 8) / laneWidth;
  }
  const mesh = view.renderer.createMesh(quad);
  const pbr = view.renderer.createMaterial({ variant: 1 });
  const target = device.createTexture({
    size: [size, size],
    format: "rgba8unorm",
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  try {
    await gpu.validate("Pavement chart", () =>
      submitCommands(device, (encoder) =>
        view.render(encoder, target.createView(), {
          width: size,
          height: size,
          msaa: false,
          shadows: false,
          camera: camera({
            position: [0, 8, 0],
            target: [0, 0, 0],
            up: [0, 0, 1],
            aspect: 1,
            fovY: Math.PI / 2,
          }),
          environment: {
            ambient: [1, 1, 1],
            sunColor: [0, 0, 0],
            skyTop: [0, 0, 0],
            skyHorizon: [0, 0, 0],
            fogDensity: 0,
          },
          batches: [
            {
              mesh,
              pbr,
              surface: "custom",
              instances: [{ model: transform(), tint: [0.016, 0.013, 0.012], roughness: 0.68 }],
            },
          ],
        }),
      ),
    );
    const color = await readPixels(device, target);
    const { normalRoughness } = view.renderer.screenInputs();
    if (!normalRoughness) throw Error("Missing pavement surface data");
    const normal = await readPixels(device, normalRoughness);
    return function sample(lane: number, d: number) {
      const index =
        4 *
        (Math.floor((8 - lane) * pixelsPerMetre) +
          size * Math.floor((start + 16 - d) * pixelsPerMetre));
      return { light: color.data[index + 1], roughness: normal.data[index + 2] };
    };
  } finally {
    target.destroy();
    pbr.destroy();
    mesh.destroy();
  }
}
async function checkWear(gpu: GPU, renderer: SceneView) {
  const grid = await chart(gpu, renderer, -8);
  check(
    grid(0, 2.64).light > grid(0, 2.1).light + 70 && grid(1.32, 2.2).light > 155,
    "Missing grid paint around the starting position",
  );
  const port = await chart(gpu, renderer, 3);
  const line = port(2.2, 5).light;
  check(line > 160 && port(2.2, 10).light < line - 50, "Lane stripe is not legible");
  const edge = Array.from({ length: 24 }, (_, i) => port(2.274, 4 + i / 12).light);
  check(Math.max(...edge) - Math.min(...edge) > 52, "Lane paint edge is unnaturally even");
  let pair = 0,
    clean = 0;
  for (let i = 1; i <= 14; i++) {
    pair += port(-0.84, 3 + i).roughness + port(0.84, 3 + i).roughness;
    clean += 2 * port(0, 3 + i).roughness;
  }
  check(clean - pair > 28 * 26, "The polished wheel tracks were lost");
  const repair = port(4.16, 5.3),
    road = port(4.16, 10.4);
  check(
    repair.roughness + 22 < road.roughness && repair.light < road.light,
    "Port resurfacing did not change the aggregate",
  );
  let sealed = 0,
    unsealed = 0;
  for (let i = 0; i < 30; i++) {
    const r = 4.61 + i * 0.046;
    sealed += port(4.19, r).light - port(4.4, r).light;
    unsealed += port(4.19, r + 5).light - port(4.4, r + 5).light;
  }

  check(
    sealed < 30 * 3 && unsealed > 30 * 4,
    "The milled repair should interrupt the old longitudinal seam",
  );
}

async function checkRunoff(gpu: GPU, renderer: SceneView) {
  const joint = bridge[0] + 44;
  const deck = await chart(gpu, renderer, joint - 8);
  const steel = deck(0, joint + 0.124),
    plain = deck(0, joint + 2);
  check(steel.roughness + 40 < plain.roughness, "Bridge expansion plate lost its steel profile");
  check(deck(0, joint).light < plain.light, "Bridge lost the recessed compression seal");
  const quay = await chart(gpu, renderer, 956);
  let water = 0,
    braking = 0,
    span = 0;
  for (let i = 0; i < 120; i++) {
    const d = i * 0.125 + 0.25;
    if (quay(-6.19, 956 + d).roughness < 83) water++;
    if (quay(0, 956 + d).roughness < 83) braking++;
    if (deck(-6.19, joint - 8 + d).roughness < 83) span++;
  }
  const tide = await chart(gpu, renderer, 880);
  let damp = 0,
    parched = 0;
  for (let i = 0; i < 100; i++) {
    let width = 0;
    for (let j = 0; j < 20; j++)
      if (tide(-4.6 - 0.1 * j, 880.35 + 0.15 * i).roughness < 83) width++;
    if (width < 4) parched++;
    if (width > 9) damp++;
  }

  check(
    damp > 10 && parched > 17,
    "A continuous wet stripe at the quay should break into distinct patches",
  );
  check(
    water > 26 && braking < 5 && span < 6,
    "Sea spray should reach the quay edge without flooding the center or bridge",
  );
}

async function checkMinification(gpu: GPU, renderer: SceneView) {
  // Advance by a quarter pixel, away from markings or changes in road mix.
  const first = await chart(gpu, renderer, 490, 32);
  const next = await chart(gpu, renderer, 490.125, 32);
  let flicker = 0;
  for (let i = 0; i < 28; i++) {
    const d = 491.25 + 0.5 * i;
    for (const lane of [-3.25, -0.25, 0.25, 3.25]) {
      flicker += Math.abs(first(lane, d).roughness - next(lane, d + 0.125).roughness);
    }
  }
  check(flicker < 28 * 4, "Subpixel movement should not cause the distant aggregate to shimmer");
}

export async function verify() {
  const gpu = await openGPU(new OffscreenCanvas(1, 1));
  try {
    const renderer = new SceneView(gpu.device, "rgba8unorm", {
      surfaceWGSL: circuitSurfaceWGSL + gateSurfaceWGSL,
      foreground: true,
      surfaceData: true,
      shadowSize: 4,
    });
    try {
      await gateContrast(gpu, renderer);
      await checkWear(gpu, renderer);
      await checkRunoff(gpu, renderer);
      await checkMinification(gpu, renderer);
      const { issues } = gpu.inspect();
      check(!issues.length, JSON.stringify(issues));
    } finally {
      renderer.destroy();
    }
  } finally {
    gpu.destroy();
  }
}
