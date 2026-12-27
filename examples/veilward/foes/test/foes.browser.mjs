import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";

test("the warden cannot fill the view from inside his own axe", async () => {
  const bundle = await build({
    stdin: {
      contents: `
 export {createFoes,foeSurfaceWGSL} from "./foes/index.ts";
 export {frameCamera} from "./camera.ts";
 export {encounter} from "./combat/world.ts";
 export {Renderer} from "@crystal/renderer";
 export {openGPU,readPixels} from "../../packages/render/gpu/src/index.ts";
 `,
      resolveDir: "examples/veilward",
    },
    write: false,
    bundle: true,
    format: "esm",
    conditions: ["crystal"],
  });
  await withBrowser(async (context) => {
    const page = await context.newPage();
    await page.route("**/*", (route) =>
      route.request().url().endsWith("/foes.js")
        ? route.fulfill({ contentType: "text/javascript", body: bundle.outputFiles[0].text })
        : route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
    );
    await page.goto("http://127.0.0.1/");
    for (const dimensions of [
      [320, 180],
      [180, 390],
    ]) {
      const samples = await page.evaluate(coverage, dimensions);
      const [front, ...rear] = samples;
      assert.ok(front > 0.061, "the warden must remain visible from the front");
      assert.ok(
        rear.every((f) => f < 0.284),
        JSON.stringify(samples),
      );
    }
  });
});

async function coverage([width, height]) {
  const { createFoes, foeSurfaceWGSL, frameCamera, encounter, Renderer, openGPU, readPixels } =
    await import("/foes.js");
  const surface = await openGPU(new OffscreenCanvas(1, 1));
  const { device } = surface;
  device.pushErrorScope("validation");
  const format = "rgba8unorm";
  // Render the actual rig as a white mask against a black sky.
  const renderer = new Renderer(device, format, {
    surfaceWGSL: `${foeSurfaceWGSL}\ns.emission=vec3f(10.);`,
    shadowSize: 128,
  });
  const target = device.createTexture({
    size: [width, height],
    format,
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const foes = createFoes(renderer);
  try {
    const s = encounter(1, []);
    Object.assign(s, { phase: "play", stage: "warden", tick: 317, courtClear: 0, spanClear: 0 });
    const hero = { position: [0, 0, 54], yaw: 0, time: 5.29 };
    const inputs = Array.from({ length: 6 }, (_, i) => ({ ...hero, visible: i === 5 }));
    const samples = [];
    for (const [d, face, i, pitch, phase, action = "slam"] of [
      [4.62, 0, 0, 0, 0],
      [8.3, 0.35, 73, -0.69, 0],
      [2.42, 0, 64, -0.26, 0.57],
      [3.2, 0, 65, -0.69, 0.57],
      [4.62, 0, 66, -0.26, 0.57],
      [4.62, 0.35, 52, -0.69, 0.57],
      [2.42, 0, 63, 0, 0.59, "sweep"],
      [4.62, 0, 63, -0.18, 0.59, "sweep"],
    ]) {
      s.yaw = s.previousYaw = (i * Math.PI) / 72;
      s.pitch = s.previousPitch = pitch;
      Object.assign(inputs[5], {
        position: [0, 0, 54 + d],
        yaw: Math.PI + face,
        action: phase ? action : "idle",
        phase,
      });
      foes.update(inputs);
      const { camera } = frameCamera(s, hero, width / height, 1, inputs);
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), {
        camera,
        width,
        height,
        batches: foes.batches,
        shadows: false,
        msaa: false,
        environment: { skyTop: [0, 0, 0], skyHorizon: [0, 0, 0] },
      });
      device.queue.submit([encoder.finish()]);
      const { data } = await readPixels(device, target);
      let n = 0;
      for (let k = 0; k < data.length; k += 4) if (data[k] > 127) n++;
      samples.push(n / (width * height));
    }
    const error = await device.popErrorScope();
    if (error) throw Error(error.message);
    return samples;
  } finally {
    foes.destroy();
    renderer.destroy();
    target.destroy();
    surface.destroy();
  }
}
