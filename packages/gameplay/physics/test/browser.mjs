import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { verifyCharacter } from "./character.mjs";
import { verifyTerrain } from "./terrain.mjs";
import { verifyVehicle } from "./vehicle.mjs";

async function assets() {
  const files = new Map();
  const prefix = fileURLToPath(new URL("../src/", import.meta.url));
  const built = await build({
    absWorkingDir: prefix,
    conditions: ["crystal"],
    entryPoints: {
      core: "@crystal/core",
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

async function createScene(threads) {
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
  return { memory, world };
}

async function dropBall({ memory, world }) {
  const base = memory.status().ram.pinned;
  const loading = world.step(120);
  const flight = memory.status().ram.pinned;
  const frame = await loading;
  const delivered = memory.status().ram.pinned;
  const hit = await world.raycast([0, 3, 0], [0, -4, 0]);
  const info = await world.inspect();
  return {
    base,
    flight,
    delivered,
    ids: [...frame.ids],
    y: frame.transforms[8],
    zRotation: frame.transforms[12],
    contacts: frame.contacts,
    hit,
    info,
  };
}

async function moveShelf({ memory, world }) {
  const shelf = { id: 3, position: [20, 2, 0], shape: { type: "box", halfExtents: [4, 0.5, 4] } };
  await world.updateStatics({ add: [shelf] });
  const added = await world.inspect();
  const addedBytes = memory.status().ram.pinned;
  const duplicate = await world.updateStatics({ add: [shelf] }).then(
    () => "unexpected success",
    (error) => error.message,
  );
  const afterFailure = memory.status().ram.pinned;
  const target = await world.raycast([20, 3, 0], [0, -3, 0]);
  await world.step(1, [{ type: "teleport", id: 25, position: [20, 4, 0] }]);
  const supported = await world.step(180);
  await world.updateStatics({ remove: [shelf.id] });
  const afterRemoval = memory.status().ram.pinned;
  const fallen = await world.step(60);
  return {
    target,
    added,
    addedBytes,
    afterFailure,
    afterRemoval,
    duplicate,
    y: supported.transforms[8],
    ids: [...supported.ids],
    dropped: fallen.transforms[8],
  };
}

async function retire({ memory, world }) {
  await Promise.all([world.dispose(), world.dispose()]);
  await world.dispose();
  return {
    remaining: memory.status().count,
    retired: await world.step().then(
      () => false,
      () => true,
    ),
  };
}

function assertStatics(result, s) {
  assert.equal(s.added.tick, result.info.tick);
  assert.equal(s.added.bodyCount, 3);
  assert.equal(s.added.streamedBodies, 1);
  assert.equal(s.addedBytes, result.base + 512);
  assert.match(s.duplicate, /duplicate/i);
  assert.equal(s.afterFailure, s.addedBytes);
  assert.equal(s.afterRemoval, result.base);
  assert.equal(s.target.id, 3);
  assert.deepEqual(s.ids, [10, 25]);
  assert.ok(Math.abs(s.y - 3) < 0.03 && s.dropped < 1);
}

async function simulate(page, threads) {
  const scene = await page.evaluateHandle(createScene, threads);
  try {
    const result = await scene.evaluate(dropBall);
    assertStatics(result, await scene.evaluate(moveShelf));
    const { remaining, retired } = await scene.evaluate(retire);
    assert.equal(result.info.initialMemoryBytes, 128 * 1024 ** 2);
    assert.equal(result.info.memoryBytes, result.info.initialMemoryBytes);
    assert.equal(result.info.snapshotBytes, 64);
    assert.equal(result.base, result.info.memoryBytes + result.info.estimatedJsBytes);
    assert.equal(result.flight, result.base + 64);
    assert.equal(result.delivered, result.base);
    assert.equal(remaining, 0);
    assert.equal(result.info.tick, 120);
    assert.equal(result.info.threads, threads);
    assert.deepEqual(result.ids, [10, 25]);
    assert.ok(Math.abs(result.y - 0.5) < 0.03);
    assert.equal(Math.abs(result.zRotation), 1);
    assert.equal(result.contacts[0].type, "begin");
    assert.equal(result.hit.id, 25);
    assert.ok(retired);
  } finally {
    await scene.dispose();
  }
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

async function runLevel(tape) {
  const { Game } = await import("/core.js");
  const { createPhysicsWorker, physicsSystem, staticBody } = await import("/physics.js");
  const { Memory } = await import("/resources.js");
  const memory = new Memory(),
    game = new Game(),
    hits = [];
  const open = () => createPhysicsWorker("/physics-worker.js", { bodies: [], memory });
  let solver = await open(),
    entity;
  function update({ inputs, world }) {
    for (const active of inputs) {
      if (!active) {
        world.destroy(entity);
        continue;
      }
      entity = world.create();
      world.set(entity, staticBody, { shape: { type: "sphere", radius: 1 }, position: [0, 0, 0] });
    }
  }
  async function probe({ tick }) {
    const hit = await solver.raycast([0, 2, 0], [0, -3, 0]);
    hits.push([tick, hit?.id ?? 0]);
  }
  game.use(physicsSystem(solver));
  game.use({
    name: "level",
    systems: [
      { phase: "update", run: update },
      { phase: "late", run: probe },
    ],
  });
  try {
    if (tape) await game.replay(tape);
    else {
      const stop = game.record();
      for (const state of [true, false, true]) {
        game.send(state);
        await game.step();
      }
      tape = stop();
    }
    await game.unuse("physics");
    if (memory.status().count) throw Error("Old worker retained its budget");
    solver = await open();
    game.use(physicsSystem(solver));
    await game.step();
  } finally {
    await game.dispose();
  }
  return { hits, tape, remaining: memory.status().count };
}

async function streamedLevel(page) {
  const first = await page.evaluate(runLevel);
  const second = await page.evaluate(runLevel, first.tape);
  assert.deepEqual(first.hits, [
    [1, 1],
    [2, 0],
    [3, 2],
    [4, 2],
  ]);
  assert.deepEqual(second.hits, first.hits);
  assert.equal(first.remaining, 0);
  assert.equal(second.remaining, 0);
}

export async function verifyPhysicsWorker(context) {
  const server = await serve();
  const page = await context.newPage();
  try {
    const root = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${root}/plain`);
    await simulate(page, 0);
    await verifyTerrain(page, 0);
    await verifyVehicle(page, 0);
    await verifyCharacter(page, 0);
    await failurePaths(page);
    await lifecycle(page);
    await streamedLevel(page);
    await abortStep(page);
    await page.goto(`${root}/isolated`);
    await simulate(page, 2);
    await verifyTerrain(page, 2);
    await verifyVehicle(page, 2);
    await verifyCharacter(page, 2);
  } finally {
    await page.close();
    server.closeAllConnections();
    server.close();
  }
}
