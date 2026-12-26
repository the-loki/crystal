import { camera } from "@crystal/geometry";
import { submitCommands } from "@crystal/gpu";
import { BudgetError, Memory } from "@crystal/resources";
import { Atmosphere, type CloudOptions, daylight } from "@crystal/sky";
import { AerialClouds, type AerialMode, aerialSize } from "@crystal/sky/aerial";
import { sample } from "../src/readback.ts";
import { plane } from "./emission.ts";

function check(condition: boolean, reason: string) {
  if (!condition) throw Error(reason);
}

const width = 97,
  height = 65;
const clouds = {
  coverage: 0.98,
  offset: [5000, 2500] as const,
  density: 20,
  base: 1200,
  thickness: 1000,
  convection: 0.86,
  steps: 48,
  distance: 90000,
};
const size = { width, height };
const near = 0.05,
  far = 100000;

function fixture(device: GPUDevice, samples: number, bank: CloudOptions = clouds, upper = 0) {
  const layer = upper > 0 ? plane(device) : undefined;
  const sky = new Atmosphere(device, { width: 256, noiseSize: 48, ...(layer && { layer }) });
  const memory = new Memory();
  const effect = new AerialClouds(device, sky, { mode: "half", memory });
  const hdr = device.createTexture({
    size,
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const depth = device.createTexture({
    size,
    format: "depth32float",
    sampleCount: samples,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const module = device.createShaderModule({
    code: `
    @vertex fn v(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
      return vec4f(f32((i<<1u)&2u)*2.-1.,f32(i&2u)*2.-1.,0.,1.);
    }
    @fragment fn f(@builtin(position) p:vec4f) -> @builtin(frag_depth) f32 {
      let x=i32(p.x);
      if(x<16||x==61){return 0.;}
      let z=select(4000.,100.,x<31||x==49);
      return ${near}/(${far}.-${near})*(${far}./z-1.);
    }`,
  });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module },
    fragment: { module, targets: [] },
    multisample: { count: samples },
    depthStencil: { format: depth.format, depthWriteEnabled: true, depthCompare: "always" },
  });
  const dest = hdr.createView(),
    source = depth.createView();
  function record(
    encoder: GPUCommandEncoder,
    altitude = 3500,
    unit = 1,
    preExposure = 1,
    enabled = true,
    range = 4000,
  ) {
    const position = [0, altitude / unit, 0] as const;
    const eye = camera({
      position,
      target: [0, (altitude + (altitude < 1200 ? 1 : -1)) / unit, 0],
      aspect: width / height,
      near: (near / unit) * (range / 4000),
      far: (far / unit) * (range / 4000),
    });
    sky.update(encoder, {
      ...daylight,
      upper,
      horizon: "planet",
      clouds: enabled ? bank : false,
      position,
      metersPerUnit: unit,
    });
    encoder
      .beginRenderPass({
        colorAttachments: [
          { view: dest, loadOp: "clear", storeOp: "store", clearValue: [8, 0, 0, 0.75] },
        ],
      })
      .end();
    const pass = encoder.beginRenderPass({
      colorAttachments: [],
      depthStencilAttachment: {
        view: source,
        depthLoadOp: "clear",
        depthStoreOp: "store",
        depthClearValue: 0,
      },
    });
    pass.setPipeline(pipeline);
    pass.draw(3);
    pass.end();
    const inputs = { depth, camera: eye, preExposure };
    effect.render(encoder, hdr, inputs);
    return inputs;
  }
  async function draw(mode: AerialMode, altitude = 3500, unit = 1, preExposure = 1, range = 4000) {
    effect.configure({ mode });
    submitCommands(device, (encoder) => record(encoder, altitude, unit, preExposure, true, range));
    const { data } = await sample(device, memory, hdr);
    return (x: number, c = 0, y = 32) => data[(x + y * width) * 4 + c];
  }
  async function destroy() {
    effect.destroy();
    effect.destroy();
    sky.destroy();
    layer?.destroy();
    hdr.destroy();
    depth.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Aerial resources were not reclaimed");
  }
  return { sky, memory, effect, hdr, record, draw, destroy };
}

export async function checkAerialBlocksUpperSky(device: GPUDevice) {
  const a = fixture(device, 1, { ...clouds, density: 3 });
  const b = fixture(device, 1, { ...clouds, density: 3 }, 5);
  try {
    for (const mode of ["full", "half"] as const) {
      const base = await a.draw(mode, 620);
      const glow = await b.draw(mode, 620);
      for (let y = 5; y < height; y += 5)
        for (let i = 15; i < width; i += 2)
          check(
            Math.abs(glow(i, 1, y) - base(i, 1, y)) < 0.008,
            "Aerial clouds projected the sky layer onto opaque geometry",
          );
    }
  } finally {
    await a.destroy();
    await b.destroy();
  }
}
export async function checkAerialDepth(device: GPUDevice) {
  for (const samples of [1, 4]) {
    const { draw, effect, destroy } = fixture(device, samples);
    try {
      for (const mode of ["full", "half"] as const) {
        const top = await draw(mode);
        const state = effect.inspect();
        const estimate = aerialSize(width, height, mode);
        check(
          state.valid &&
            state.layerBytes === estimate.layerBytes &&
            state.uniformBytes === estimate.uniformBytes,
          "Invalid aerial allocation",
        );
        for (const y of [0, 31, 32, 64]) {
          for (const x of [0, 15, 16, 29, 30, 49, 61]) {
            check(
              top(x, 0, y) === 8 && top(x, 1, y) === 0,
              "A clear sky or foreground edge received clouds twice",
            );
          }
          for (const x of [31, 47, 48, 50, 60, 62, 96]) {
            check(
              top(x, 0, y) < 5 && top(x, 2, y) > 0,
              "Distant terrain was visible through an opaque bank",
            );
            check(top(x, 3, y) === 0.75, "Cloud compositing overwrote scene alpha");
          }
        }
        const scaled = await draw(mode, 3500, 100, 2);
        check(
          Math.abs(scaled(48, 2) - 2 * top(48, 2)) < 0.003,
          "Aerial depth or pre-exposure changed with scene scale",
        );
        const below = await draw(mode, 500);
        check(below(49) === 8 && below(48) < 5, "Clouds behind a near surface hid the foreground");
        const inside = await draw(mode, 1700);
        check(
          inside(48) < inside(49) && inside(49) < 8,
          "Entering clouds skipped the partial segment",
        );
      }
    } finally {
      await destroy();
    }
  }
}

export async function checkAerialBudget(device: GPUDevice) {
  const { record, effect, sky, memory, hdr, destroy } = fixture(device, 1);
  try {
    const denied = new Memory({ vram: 79 });
    const cloud = new AerialClouds(device, sky, { mode: "full", memory: denied });
    const marker = Error("Abort frame");
    try {
      submitCommands(device, (encoder) => {
        const inputs = record(encoder);
        try {
          cloud.render(encoder, hdr, inputs);
          throw Error("Aerial limit was not enforced");
        } catch (error) {
          if (!(error instanceof BudgetError)) throw error;
        }
        throw marker;
      });
    } catch (error) {
      if (error !== marker) throw error;
    } finally {
      cloud.destroy();
    }
    check(
      !effect.inspect().valid && effect.inspect().frame === 0 && denied.status().count === 0,
      "Aborted aerial frame remained valid",
    );
    submitCommands(device, (encoder) => record(encoder));
    const charged = effect.inspect();
    check(
      charged.valid && memory.status().vram.used === charged.layerBytes + charged.uniformBytes,
      "Aerial pass reserved extra textures",
    );
    effect.configure({ mode: "off" });
    check(memory.status().vram.pending > 0, "Disabled clouds released in-flight memory");
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Disabled aerial pass kept its resources");
    effect.configure({ mode: "half" });
    submitCommands(device, (encoder) => record(encoder));
    submitCommands(device, (encoder) => record(encoder, 3500, 1, 1, false));
    await device.queue.onSubmittedWorkDone();
    check(
      memory.status().count === 0 && !effect.inspect().valid,
      "Clear weather kept the aerial layer",
    );
  } finally {
    await destroy();
  }
}

export async function checkAerialSeams(device: GPUDevice) {
  for (const coverage of [0.39, 0.98]) {
    const { draw, effect, destroy } = fixture(device, 1, { ...clouds, coverage });
    try {
      for (const mode of ["full", "half"] as const) {
        effect.configure({ steps: 24 });
        const far = await draw(mode);
        // The cloud density vanishes in the first 2% of the layer. A ridge just
        // 10 metres above the nominal base must not change the light in front.
        const ridge = await draw(mode, 3500, 1, 1, 2290);
        let peak = 0;
        for (let y = 0; y < height; y++)
          for (let x = 31; x < width; x++) {
            if (x === 49) continue;
            for (let c = 0; c < 3; c++)
              peak = Math.max(peak, Math.abs(far(x, c, y) - ridge(x, c, y)));
          }
        check(peak < 0.003, `Hidden mountain changed the cloud column by ${peak}`);
        const cockpit = await draw(mode, 1335, 1, 1, 4);
        let nearest = 8;
        for (let y = 0; y < height; y++)
          for (const x of [18, 20, 28, 49]) nearest = Math.min(nearest, cockpit(x, 0, y));
        check(nearest > 7.96, `Cloud leak over a nearby cockpit, minimum value ${nearest}`);
      }
    } finally {
      await destroy();
    }
  }
}
