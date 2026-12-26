import { createGrove, floraSurfaceWGSL } from "@crystal/flora";
import { camera, plane, transform } from "@crystal/geometry";
import { openGPU, readPixels, submitCommands } from "@crystal/gpu";
import { type Batch, Renderer, type Vec3 } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";

import { Atmosphere, daylight } from "@crystal/sky";
import { checkPlantMotion } from "./motion.ts";
import { site } from "./site.ts";

export type Photo = (name: string, data: string) => Promise<void>;

async function checkMask(device: GPUDevice, renderer: Renderer, memory: Memory) {
  const width = 640,
    height = 400;
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [width, height],
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const ground = renderer.createMesh(plane(45, 45, [0.46, 0.46, 0.46]));
  const plant = { kind: "pine", height: 5, position: [1, 0, 0] } as const;
  const denied = new Memory({ vram: 1 });
  try {
    createGrove(renderer, [plant], { device, memory: denied });
    throw Error("Insufficient atlas budget should fail before GPU upload");
  } catch (error) {
    if (!(error instanceof BudgetError)) throw error;
  }
  if (denied.usage().ram.used !== 0) throw Error("Leaked atlas construction");
  const grove = createGrove(renderer, [plant], { memory, device, wind: 2 });
  const eye = camera({
    position: [0, 7, 9],
    target: [-1, 1, 0],
    aspect: width / height,
    fovY: 0.9,
  });
  const [batch] = grove.update(eye.position);
  if (!batch.pbr?.masked || !batch.albedoMap || grove.stats.atlasBytes < 1)
    throw Error("Missing cutouts");
  const solid = renderer.createMaterial({ variant: 501 });
  async function draw(pine: Batch, shadows: boolean) {
    submitCommands(device, (e) =>
      renderer.render(e, target.createView(), {
        width,
        height,
        camera: eye,
        shadows,
        msaa: false,
        batches: [pine, { mesh: ground, instances: [{ model: transform() }] }],
        environment: {
          sunDirection: [1, 1, 0.07],
          shadowRadius: 8,
          fogDensity: 0,
          ambient: [0.13, 0.14, 0.15],
        },
      }),
    );
    return (await readPixels(device, target)).data;
  }
  try {
    const full = { ...batch, pbr: solid };
    const lit = await draw(batch, false);
    const dark = await draw(batch, true);
    const noMask = await draw(full, false);
    const fullShadow = await draw(full, true);
    let holes = 0,
      shadow = 0,
      leaf = 0;
    for (let i = 0; i < lit.length; i += 4) {
      if (Math.abs(lit[i] - noMask[i]) > 12) {
        leaf++;
        continue;
      }
      if (lit[i] < 154 || Math.abs(lit[i] - noMask[i]) > 2) continue;
      if (lit[i] - dark[i] > 32) shadow++;
      if (dark[i] - fullShadow[i] > 24) holes++;
    }
    grove.update(eye.position, 1.82);
    const moved = await draw(batch, true);
    let wind = 0;
    for (let i = 0; i < moved.length; i += 4)
      if (lit[i] > 154 && Math.abs(lit[i] - noMask[i]) <= 2 && Math.abs(dark[i] - moved[i]) > 15)
        wind++;
    if (wind < 12) throw Error("Shadows did not move in wind");
    console.log("Leaf silhouette, shadow, sun flecks, wind", leaf, shadow, holes, wind);
    if (holes < 40 || leaf < 100 || shadow < 200)
      throw Error("Missing foliage silhouette or dappled shadows");
  } finally {
    solid.destroy();
    target.destroy();
    ground.destroy();
    grove.destroy();
  }
}

export async function run(photo: Photo) {
  const gpu = await openGPU(new OffscreenCanvas(1, 1));
  const { device } = gpu;
  console.log("WebGPU", device.adapterInfo.vendor);
  const memory = new Memory();
  device.pushErrorScope("validation");
  const sky = new Atmosphere(device, { memory, width: 1536 });
  submitCommands(device, (e) =>
    sky.update(e, { ...daylight, sunDirection: [-0.68, 0.58, 0.3], sunIntensity: 5.4 }),
  );
  const renderer = new Renderer(device, "rgba8unorm", {
    memory,
    shadowSize: 2048,
    sky,
    surfaceWGSL: `${floraSurfaceWGSL}if(materialVariant()==888u){
      let veins=noise(p*3.);
      let stones=noise(p*18.+veins*2.);
      let grain=noise(p*77.+stones*2.);
      let grit=noise(p*202.);
      let dirt=veins*.32+stones*.25+grain*.32+grit*.11;
      s.albedo*=mix(vec3f(.23,.211,.13),vec3f(1.36,1.27,1.23),smoothstep(.14,.91,dirt));
      s.albedo+=vec3f(.09,.072,.047)*smoothstep(.71,.79,dirt);
      s.normal=unit(s.normal+vec3f(grain-.5,grit-.5,stones-.5)*.54);
      s.roughness=.89;
    }`,
  });
  try {
    await checkPlantMotion(device);
    await checkMask(device, renderer, memory);
    await visit(device, renderer, memory, photo, false);
    await visit(device, renderer, memory, photo, true);
  } finally {
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    sky.destroy();
  }
  const error = await device.popErrorScope();
  gpu.destroy();
  if (error) throw Error(error.message);
  if (memory.status().count) throw Error("Leaked grove resources");
  console.log("PASS Grove");
}

async function save(device: GPUDevice, target: GPUTexture, name: string, photo: Photo) {
  const { data, width, height } = await readPixels(device, target);
  const output = new OffscreenCanvas(width, height);
  const c = output.getContext("2d");
  if (!c) throw Error("No capture canvas");
  c.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  const blob = await output.convertToBlob();
  const reader = new FileReader();
  await new Promise<void>((ok, bad) => {
    reader.onerror = bad;
    reader.onload = () => ok();
    reader.readAsDataURL(blob);
  });
  await photo(name, String(reader.result).split(",")[1]);
}

async function visit(
  device: GPUDevice,
  renderer: Renderer,
  memory: Memory,
  photo: Photo,
  tropical: boolean,
) {
  const width = 1440,
    height = 900;
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [width, height],
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const out = target.createView();
  const terrain = site(renderer, tropical);
  const grove = createGrove(renderer, terrain.plants, { device, memory });
  async function shoot(name: string, position: Vec3, point: Vec3, fovY: number) {
    const eye = camera({ position, target: point, fovY, aspect: width / height });
    const environment = {
      sunDirection: [-0.68, 0.58, 0.3] as const,
      sunColor: tropical ? ([3.48, 3.11, 2.37] as const) : ([4.54, 3.92, 2.83] as const),
      ambient: tropical ? ([0.156, 0.241, 0.211] as const) : ([0.277, 0.324, 0.415] as const),
      shadowRadius: position[1] < 1 ? 7.5 : 16,
      shadowCenter: point,
      shadowBias: 0.00025,
      fogDensity: tropical ? 0.018 : 0.011,
      fogColor: tropical ? ([0.248, 0.393, 0.365] as const) : ([0.39, 0.51, 0.62] as const),
    };
    const draw = () => {
      const batches = [...terrain.batches, ...grove.update(eye.position)];
      submitCommands(device, (e) =>
        renderer.render(e, out, { width, height, camera: eye, batches, msaa: true, environment }),
      );
    };
    draw();
    draw();
    const info = await renderer.readStats();
    if (name === "coast" || name === "banyan") {
      const start = performance.now();
      for (let i = 0; i < 24; i++) draw();
      const cpu = (performance.now() - start) / 24;
      await device.queue.onSubmittedWorkDone();
      console.log(
        "Warm frame",
        name,
        JSON.stringify({ cpu, elapsed: (performance.now() - start) / 24 }),
      );
    }
    console.log(
      name,
      JSON.stringify({
        ...grove.stats,
        visiblePlants: info.visibleByBatch.slice(2).reduce((total, n) => total + n, 0),
        uploadedBytes: info.uploadedBytes,
        memory: memory.usage(),
      }),
    );
    if (
      info.visible >= info.instances ||
      !info.visible ||
      info.uploadedBytes !== 0 ||
      grove.stats.plants < 4000
    )
      throw Error("Unexpected visibility or upload");
    await save(device, target, name, photo);
  }
  try {
    if (tropical) {
      await shoot("banyan", [0.1, 2.02, 9], [0.58, 4, -1], 1.03);
      await shoot("roots", [0.3, 1.3, 3.8], [2.79, 2, -2], 0.897);
      await shoot("fern", [0.77, 0.81, 6.36], [2.15, 0.52, 5.36], 0.785);
    } else {
      await shoot("coast", [0.46, 1.73, 11.65], [0, 4.31, -2.1], 0.965);
      await shoot("promenade", [-0.22, 1.57, 4.97], [-0.38, 2.25, -5], 0.874);
      await shoot("lavender", [0.39, 0.92, 5.9], [2.04, 0.69, 4.24], 0.691);
    }
  } finally {
    grove.destroy();
    terrain.destroy();
    target.destroy();
  }
}
