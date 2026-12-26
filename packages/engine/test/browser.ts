import { component, createEngine, operation, schema as s } from "@crystal/engine";

function expect(test: unknown, reason: string): asserts test {
  if (!test) throw Error(reason);
}

export async function checkEngine() {
  const engine = await createEngine<number>(new OffscreenCanvas(16, 8));
  const points = component<{ score: number }>("points");
  const player = engine.world.create();
  engine.world.set(player, points, { score: 0 });
  const state = () => engine.world.singleton(points);
  const agent = engine.connect(["read", "write", "debug"]);
  const log: number[] = [];
  engine.use({
    name: "counter",
    systems: [
      {
        phase: "update",
        run: ({ inputs }) => {
          for (const input of inputs) state().score += input;
        },
      },
    ],
    draw: ({ tick, encoder, view }) => {
      log.push(tick);
      encoder
        .beginRenderPass({
          colorAttachments: [
            { view, loadOp: "clear", storeOp: "store", clearValue: [state().score / 255, 0, 0, 1] },
          ],
        })
        .end();
    },
    operations: [
      operation({
        id: "play.add",
        summary: "Add points",
        permission: "write",
        input: s.object({ amount: s.integer({ minimum: 1, maximum: 50 }) }),
        run: ({ amount }) => engine.send(amount),
      }),
    ],
  });
  try {
    engine.send(12);
    await engine.step();
    expect(state().score === 12, "Developer input missed the tick");
    expect((await agent.invoke("play.add", { amount: 12 })).ok, "Agent send failed");
    expect(state().score === 12, "State changed before the tick");
    const result = await agent.invoke("game.step", { count: 1 });
    expect(result.ok && state().score === 24, "Agent tick missed the input");
    expect(log.join(",") === "1,2", "Render must follow complete ticks");
    expect(!engine.connect(["read"]).describe("play.add").ok, "Write permission leaked");
    const pixels = await engine.capture();
    expect(pixels.data[0] === 24, "Readback does not reflect the score");
    await engine.unuse("counter");
    expect(!agent.describe("play.add").ok, "Uninstalled operation stayed visible");
  } finally {
    await engine.dispose();
  }
  expect(!agent.describe("game.step").ok, "Disposed engine stayed callable");
}

export async function checkClock() {
  const canvas = document.createElement("canvas");
  const engine = await createEngine(canvas, { hz: 120 });
  const agent = engine.connect(["debug", "write", "read"]);
  const names = [
    "game.status",
    "game.pause",
    "game.resume",
    "game.step",
    "world.entities",
    "gpu.inspect",
    "gpu.sample",
    "gpu.preview",
    "debug.history",
  ];
  try {
    for (const name of names) expect(agent.describe(name).ok, `Undiscoverable operation ${name}`);
    engine.resize(50, 40, 2);
    engine.use({
      name: "clear",
      systems: [],
      draw: ({ encoder, view }) => {
        encoder
          .beginRenderPass({
            colorAttachments: [
              { view, loadOp: "clear", storeOp: "store", clearValue: [1, 0, 0, 1] },
            ],
          })
          .end();
      },
    });
    engine.start();
    const later = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    for (let i = 0; i < 20 && engine.tick === 0; i++) await later();
    expect(engine.tick > 0, "Frame clock did not advance");
    await agent.invoke("game.pause");
    const current = engine.tick;
    await later();
    await later();
    expect(current === engine.tick, "Paused clock advanced");
    const result = await agent.invoke("gpu.sample", { x: 99, y: 79 });
    expect(
      result.ok && JSON.stringify(result.value).includes("[255,0,0,255]"),
      "Wrong sampled pixel",
    );
    const preview = await agent.invoke("gpu.preview", { maxWidth: 70, maxHeight: 32 });
    expect(preview.ok, "Preview failed");
    const picture = preview.value as {
      width: number;
      height: number;
      mimeType: string;
      data: string;
    };
    expect(
      picture.width === 40 && picture.height === 32,
      "Preview stretched or exceeded its bound",
    );
    expect(picture.mimeType === "image/png", "Wrong preview type");
    const bytes = Uint8Array.from(atob(picture.data), (ch) => ch.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    try {
      expect(image.width === 40 && image.height === 32, "Encoded PNG dimensions differ");
      const paint = new OffscreenCanvas(1, 1).getContext("2d");
      expect(paint, "Cannot check the pixel");
      paint.drawImage(image, 0, 0);
      expect(
        paint.getImageData(0, 0, 1, 1).data.join(",") === "255,0,0,255",
        "Preview color mismatch",
      );
    } finally {
      image.close();
    }
    const original = await agent.invoke("gpu.preview");
    expect(
      original.ok && JSON.stringify(original.value).includes('"width":100'),
      "Upscaled the frame",
    );
    expect(!engine.connect(["read"]).describe("gpu.preview").ok, "Preview bypassed debug grant");
    for (const maxWidth of [0, 1.5, 1025]) {
      const invalid = await agent.invoke("gpu.preview", { maxWidth });
      expect(!invalid.ok && invalid.error.code === "INVALID_ARGUMENT", "Accepted invalid width");
    }
    expect(current === engine.tick, "Diagnostic advanced simulation");
    await Promise.all([engine.step(2), engine.step(3)]);
    expect(engine.tick === current + 5, "Manual ticks overlapped");
  } finally {
    await engine.dispose();
  }
}

export async function checkResourcePolicy() {
  const engine = await createEngine(new OffscreenCanvas(8, 8), {
    memory: { ram: 256, vram: 512, idleFrames: 2 },
  });
  const agent = engine.connect(["read", "write", "debug"]);
  try {
    const active = engine.resources.reserve("visible", { ram: 32 });
    let freed = 0;
    const cache = engine.resources.asset({
      label: "scratch",
      vram: 256,
      create: () =>
        engine.surface.device.createBuffer({ size: 256, usage: GPUBufferUsage.COPY_DST }),
      dispose: (value) => {
        freed++;
        value.destroy();
      },
    });
    cache.acquire().release();
    const status = await agent.invoke("resources.status", {});
    expect(
      status.ok && JSON.stringify(status).includes('"idle":256'),
      "Idle GPU buffer was invisible",
    );
    const list = await agent.invoke("resources.list", { limit: 1 });
    expect(list.ok && JSON.stringify(list.value).includes("visible"), "Missing asset label");
    expect(
      !engine.connect(["read"]).describe("resources.trim").ok,
      "Read-only agent can release assets",
    );
    const trim = await agent.invoke("resources.trim", { vram: 0 });
    expect(
      trim.ok && engine.resources.status().ram.pinned === 32 && freed === 1,
      "Trimmed an active resource",
    );
    cache.acquire().release();
    await engine.render();
    expect(engine.resources.status().vram.idle === 256, "Trimmed idle resource early");
    await engine.render();
    expect(engine.resources.status().vram.used === 0, "Idle cache retained after expiry");
    active.release();
    cache.acquire().release();
  } finally {
    await engine.dispose();
  }
  expect(engine.resources.status().count === 0, "Resource leaked on disposal");
}

export async function checkAfterSubmit() {
  const engine = await createEngine(new OffscreenCanvas(4, 4));
  const order: string[] = [];
  try {
    engine.use({
      name: "feedback",
      systems: [],
      draw: ({ afterSubmit }) => {
        afterSubmit(() => {
          order.push("read");
        });
        order.push("encode");
      },
    });
    engine.use({
      name: "overlay",
      systems: [],
      draw: () => {
        order.push("overlay");
      },
    });
    await engine.render();
    expect(
      order.join(",") === "encode,overlay,read",
      "Feedback was processed before the last pass",
    );
  } finally {
    await engine.dispose();
  }
}
