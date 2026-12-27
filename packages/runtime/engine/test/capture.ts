import { createEngine, type Frame } from "@crystal/engine";

function check(test: unknown, message: string): asserts test {
  if (!test) throw Error(message);
}

function paint({ view, encoder }: Frame) {
  const pass = encoder.beginRenderPass({
    colorAttachments: [{ view, loadOp: "clear", storeOp: "store", clearValue: [0.25, 0, 1, 1] }],
  });
  pass.end();
}

export async function checkPixelBudget() {
  const engine = await createEngine(new OffscreenCanvas(1024, 512), {
    memory: { ram: 8, vram: 4 },
  });
  const agent = engine.connect(["debug"]);
  try {
    engine.use({ name: "sky", systems: [], draw: paint });
    const pixel = await agent.invoke("gpu.sample", { x: 1023, y: 511 });
    check(
      pixel.ok && JSON.stringify(pixel.value).includes("[64,0,255,255]"),
      "Pixel copied the wrong color",
    );
    const { vram, ram, count } = engine.resources.status();
    check(
      vram.peak === 4 && ram.peak === 8 && !count,
      "Sampling one pixel must account for just one texel and the mapped range",
    );
    const out = await agent.invoke("gpu.sample", { x: 1024, y: 0 });
    check(
      !out.ok && engine.surface.inspect().frame === 1,
      "Out of range coordinates must not submit work",
    );
    const all = await engine.capture().catch(() => false);
    check(!all && engine.resources.status().denied === 1, "Frame capture ignored budget");
    check(!engine.resources.status().count, "A denied capture retained a reservation");
  } finally {
    await engine.dispose();
  }
}

export async function checkReadbackPitch() {
  const width = 65,
    height = 3,
    packed = width * height * 4,
    staging = 512 * (height - 1) + width * 4;
  const engine = await createEngine(new OffscreenCanvas(width, height), {
    memory: { ram: packed + staging, vram: staging },
  });
  try {
    engine.use({ name: "sky", systems: [], draw: paint });
    const image = await engine.capture();
    const { ram, vram, count } = engine.resources.status();
    check(
      image.data.length === packed && image.data[packed - 4] === 64,
      "Invalid pitch in the last row",
    );
    check(
      vram.peak === staging && ram.peak === packed + staging && !count,
      "Padded copy didn't retire",
    );
  } finally {
    await engine.dispose();
  }
}

export async function checkPreviewBudget() {
  const engine = await createEngine(new OffscreenCanvas(1024, 512), {
    memory: { ram: 65536, vram: 2048 },
  });
  const agent = engine.connect(["debug"]);
  try {
    engine.use({ name: "sky", systems: [], draw: paint });
    await agent.invoke("trace.configure", { enabled: true });
    const preview = await agent.invoke("gpu.preview", { maxWidth: 32 });
    check(
      preview.ok && JSON.stringify(preview.value).includes('"height":16'),
      "A 32 x 16 preview read back the full 1024 x 512 surface",
    );
    const { ram, vram, count } = engine.resources.status();
    check(
      vram.peak === 2048 && ram.peak >= 2048 && !count,
      "Preview staging was unaccounted or retained",
    );
    const trace = await agent.invoke("trace.frames", {});
    check(
      trace.ok && JSON.stringify(trace.value).includes('"vram":{"used":0,"peak":2048}'),
      "Trace missed preview cost",
    );
    check(
      !(await agent.invoke("gpu.preview", { maxWidth: 33 })).ok,
      "Oversized preview ignored budget",
    );
    check(
      engine.resources.status().denied === 1 && engine.surface.inspect().frame === 1,
      "A rejected preview submitted work",
    );
    check(!engine.surface.inspect().issues.length, "Invalid presentation texture usage");
  } finally {
    await engine.dispose();
  }
}

export async function checkPreviewOrientation() {
  const engine = await createEngine(new OffscreenCanvas(128, 64));
  const device = engine.surface.device;
  const module = device.createShaderModule({
    code: `
 @vertex fn v(@builtin(vertex_index) id:u32)->@builtin(position) vec4f {
   return vec4f(array(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3))[id],0,1);
 }
 @fragment fn p(@builtin(position) p:vec4f)->@location(0) vec4f{
   return vec4f(select(0.,1.,p.x>=64),select(0.,1.,p.y<32),0,1);
 }`,
  });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module },
    fragment: { module, targets: [{ format: engine.surface.format }] },
  });
  engine.use({
    name: "corners",
    systems: [],
    draw({ view, encoder }) {
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view, loadOp: "clear", clearValue: [0, 0, 0, 1], storeOp: "store" }],
      });
      pass.setPipeline(pipeline);
      pass.draw(3);
      pass.end();
    },
  });
  try {
    const top = await engine.sample(127, 0);
    const bottom = await engine.sample(0, 63);
    check(
      top.rgba.join(",") === "255,255,0,255" && bottom.rgba.join(",") === "0,0,0,255",
      "Wrong sample origin",
    );
    const shot = await engine.preview(32, 16);
    const image = await createImageBitmap(
      new Blob([Uint8Array.from(atob(shot.data), (c) => c.charCodeAt(0))], { type: shot.mimeType }),
    );
    try {
      const ctx = new OffscreenCanvas(32, 16).getContext("2d");
      check(ctx, "No image reader");
      ctx.drawImage(image, 0, 0);
      for (const [x, y, expected] of [
        [31, 0, top.rgba],
        [0, 15, bottom.rgba],
      ] as const)
        check(
          ctx.getImageData(x, y, 1, 1).data.join(",") === expected.join(","),
          "Preview differs from sample",
        );
    } finally {
      image.close();
    }
    check(engine.resources.status().count === 0, "Debug calls leaked resources");
  } finally {
    await engine.dispose();
  }
}

export async function checkCaptureFailures() {
  const engine = await createEngine(new OffscreenCanvas(128, 64));
  try {
    engine.use({
      name: "failure",
      systems: [],
      draw() {
        throw Error("Cannot encode frame");
      },
    });
    for (const capture of [
      () => engine.preview(),
      () => engine.sample(0, 0),
      () => engine.capture(),
    ]) {
      const result = await capture().catch((error) => String(error));
      check(
        typeof result === "string" && result.includes("Cannot encode frame"),
        "Draw failure was lost",
      );
      check(!engine.resources.status().count, "A failed capture retained a reservation");
    }
  } finally {
    await engine.dispose();
  }
}
