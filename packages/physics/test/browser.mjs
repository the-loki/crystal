import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

async function assets() {
  const files = new Map();
  const prefix = fileURLToPath(new URL("../src/", import.meta.url));
  const built = await build({
    absWorkingDir: prefix,
    conditions: ["crystal"],
    entryPoints: {
      resources: "@crystal/resources",
      physics: "@crystal/physics",
      "physics-worker": "@crystal/physics/worker",
    },
    bundle: true,
    format: "esm",
    platform: "browser",
    write: false,
    outdir: prefix,
  });
  for (const file of built.outputFiles) {
    files.set(`/${basename(file.path)}`, file.contents);
    assert.ok(file.contents.byteLength < 1_000_000, "Jolt must stay outside application bundles");
  }
  for (const name of ["wasm-compat", "wasm-compat-multithread"]) {
    const path = fileURLToPath(import.meta.resolve(`jolt-physics/${name}`));
    files.set(`/${basename(path)}`, await readFile(path));
  }
  files.set("/silent.js", "");
  files.set("/failed.js", "throw Error('Worker failed during startup')");
  return files;
}

async function serve() {
  const files = await assets();
  const server = createServer((req, res) => {
    if (req.url !== "/plain") {
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
      res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    }
    if (req.url === "/plain" || req.url === "/isolated") {
      res.setHeader("Content-Type", "text/html");
      res.end("<!DOCTYPE html><title>Physics test</title>");
      return;
    }
    if (!files.has(req.url)) res.statusCode = 404;
    res.setHeader("Content-Type", "text/javascript");
    res.end(files.get(req.url));
  });
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  return server;
}

async function simulate(page, threads) {
  const result = await page.evaluate(async (threads) => {
    const { createPhysicsWorker } = await import("/physics.js");
    const { Memory } = await import("/resources.js");
    const memory = new Memory();
    const world = await createPhysicsWorker("/physics-worker.js", {
      memory,
      threads,
      bodies: [
        {
          id: 10,
          motion: "static",
          position: [0, -0.5, 0],
          shape: { type: "box", halfExtents: [8, 0.5, 8] },
        },
        {
          id: 25,
          motion: "dynamic",
          position: [0, 3, 0],
          shape: { type: "sphere", radius: 0.5 },
          rotation: [0, 0, 1, 0],
        },
      ],
      watchContacts: [[10, 25]],
    });
    const base = memory.status().ram.pinned;
    const loading = world.step(120);
    const flight = memory.status().ram.pinned;
    const frame = await loading;
    const delivered = memory.status().ram.pinned;
    const hit = await world.raycast([0, 3, 0], [0, -4, 0]);
    const info = await world.inspect();
    await Promise.all([world.dispose(), world.dispose()]);
    await world.dispose();
    return {
      base,
      flight,
      delivered,
      remaining: memory.status().count,
      ids: [...frame.ids],
      y: frame.transforms[8],
      zRotation: frame.transforms[12],
      contacts: frame.contacts,
      hit,
      info,
      retired: await world.step().then(
        () => false,
        () => true,
      ),
    };
  }, threads);
  assert.equal(result.info.initialMemoryBytes, 128 * 1024 ** 2);
  assert.equal(result.info.memoryBytes, result.info.initialMemoryBytes);
  assert.equal(result.info.snapshotBytes, 64);
  assert.equal(result.base, result.info.memoryBytes + result.info.estimatedJsBytes);
  assert.equal(result.flight, result.base + 64);
  assert.equal(result.delivered, result.base);
  assert.equal(result.remaining, 0);
  assert.equal(result.info.tick, 120);
  assert.equal(result.info.threads, threads);
  assert.deepEqual(result.ids, [10, 25]);
  assert.ok(Math.abs(result.y - 0.5) < 0.03);
  assert.equal(Math.abs(result.zRotation), 1);
  assert.equal(result.contacts[0].type, "begin");
  assert.equal(result.hit.id, 25);
  assert.ok(result.retired);
}

async function failurePaths(page) {
  const errors = await page.evaluate(async () => {
    const { createPhysicsWorker } = await import("/physics.js");
    const { Memory } = await import("/resources.js");
    const memory = new Memory();
    const failed = async (url, opts = {}) => {
      const worker = createPhysicsWorker(url, { bodies: [], memory, ...opts });
      const guard = new Promise((resolve) => setTimeout(() => resolve("test guard"), 1500));
      return Promise.race([
        guard,
        worker.then(
          () => "unexpected success",
          (error) => error.message,
        ),
      ]);
    };
    const abort = new AbortController();
    const pending = failed("/silent.js", { signal: abort.signal });
    abort.abort();
    return [
      await failed("/silent.js", { timeoutMs: 100 }),
      await failed("/failed.js"),
      await failed("/physics-worker.js", { threads: 1 }),
      await failed("/physics-worker.js", { moduleUrl: "./missing.js" }),
      await pending,
      await failed("/missing.js", { memory: new Memory({ ram: 1 }) }),
      memory.status().count,
    ];
  });
  assert.match(errors[0], /timed out/i);
  assert.match(errors[1], /failed/i);
  assert.match(errors[2], /isolat/i);
  assert.match(errors[3], /module/i);
  assert.match(errors[4], /abort/i);
  assert.match(errors[5], /needs.*ram/i);
  assert.equal(errors[6], 0);
}

async function abortStep(page) {
  const result = await page.evaluate(async () => {
    const { createPhysicsWorker } = await import("/physics.js");
    const { Memory } = await import("/resources.js");
    const memory = new Memory();
    const controller = new AbortController();
    const world = await createPhysicsWorker("/physics-worker.js", {
      memory,
      signal: controller.signal,
      bodies: [
        { id: 1, motion: "dynamic", position: [0, 1, 0], shape: { type: "sphere", radius: 1 } },
      ],
    });
    const step = world.step(600).then(
      () => "unexpected success",
      (error) => error.name,
    );
    controller.abort();
    const error = await step;
    await world.dispose();
    return [error, memory.status().count];
  });
  assert.deepEqual(result, ["AbortError", 0]);
}

async function lifecycle(page) {
  const result = await page.evaluate(async () => {
    const { createPhysicsWorker } = await import("/physics.js");
    const { Memory } = await import("/resources.js");
    const memory = new Memory();
    const world = await createPhysicsWorker("/physics-worker.js", {
      memory,
      moduleUrl: "./jolt-physics.wasm-compat.js",
      gravity: [0, 0, 0],
      bodies: [
        {
          id: 1,
          motion: "dynamic",
          position: [1, 0, 0],
          shape: { type: "sphere", radius: 0.5 },
          mass: 2,
        },
      ],
    });
    const failed = (promise) =>
      promise.then(
        () => "unexpected success",
        (error) => error.message,
      );
    const pin = memory.reserve("Pressure", {
      ram: memory.status().ram.limit - memory.status().ram.used,
    });
    const rejected = await failed(world.step());
    pin.release();
    const invalid = await failed(world.step(1, [{ type: "velocity", id: 7, velocity: [1, 2, 3] }]));
    const flight = world.step(10, [{ type: "impulse", id: 1, impulse: [8, 0, 0] }]);
    const busy = await failed(world.inspect());
    const frame = await flight;
    const moved = structuredClone(frame, { transfer: [frame.ids.buffer, frame.transforms.buffer] });
    const second = await world.step(0);
    const inFlight = failed(world.step(30));
    await world.dispose();
    return {
      invalid,
      busy,
      pending: await inFlight,
      remaining: memory.status().count,
      rejected,
      tick: second.tick,
      aligned: second.transforms[0] === moved.transforms[0],
      moved: moved.transforms[0],
      empty: frame.ids.byteLength + frame.transforms.byteLength === 0,
    };
  });
  assert.equal(result.remaining, 0);
  assert.match(result.rejected, /needs.*ram/);
  assert.match(result.invalid, /7/);
  assert.match(result.busy, /busy/);
  assert.match(result.pending, /disposed/);
  assert.ok(result.empty && result.aligned && result.moved > 1);
  assert.equal(result.tick, 10);
}

export async function verifyPhysicsWorker(context) {
  const server = await serve();
  const page = await context.newPage();
  try {
    const root = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${root}/plain`);
    await simulate(page, 0);
    await failurePaths(page);
    await lifecycle(page);
    await abortStep(page);
    await page.goto(`${root}/isolated`);
    await simulate(page, 2);
  } finally {
    await page.close();
    server.closeAllConnections();
    server.close();
  }
}
