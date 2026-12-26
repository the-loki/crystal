import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { promisify } from "node:util";
import { options } from "./record.mjs";
import { recordServer } from "./record-server.mjs";

test("Recording only accepts local scenes, new MP4 destinations, and supported native formats", () => {
  const parse = (...args) => options(args, ["pinball"]);
  assert.deepEqual(parse("pinball", "movie.mp4"), {
    name: "pinball",
    output: "movie.mp4",
    width: 2560,
    height: 1440,
    fps: 60,
    encoder: "libx264",
  });
  assert.deepEqual(
    parse(
      "pinball",
      "clip.mp4",
      "--fps",
      "30",
      "--encoder",
      "h264_nvenc",
      "--size",
      "1280x720",
      "--frames",
      "16",
    ),
    {
      name: "pinball",
      output: "clip.mp4",
      width: 1280,
      height: 720,
      fps: 30,
      encoder: "h264_nvenc",
      frames: 16,
    },
  );
  for (const args of [
    [],
    ["missing", "out.mp4"],
    ["../pinball", "out.mp4"],
    ["pinball"],
    ["pinball", "https://example.com/out.mp4"],
    ["pinball", "out.mp4.tmp"],
    ["pinball", "out.mp4", "other"],
    ["pinball", "out.mp4", "--desktop"],
  ]) {
    assert.throws(() => parse(...args));
  }
  for (const [flag, value] of [
    ["--size", "1281x720"],
    ["--size", "8000x8000"],
    ["--size", "0x0"],
    ["--fps", "24"],
    ["--frames", "0"],
    ["--frames", "1.5"],
    ["--encoder", "copy"],
  ])
    assert.throws(() => parse("pinball", "out.mp4", flag, value));
});

test("A local input recording is bounded before a browser starts and existing files are preserved", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "crystal-input-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const run = (...args) =>
    promisify(execFile)(process.execPath, ["scripts/record.mjs", "pinball", ...args], {
      env: { ...process.env, TMPDIR: dir, CHROMIUM_PATH: join(dir, "none") },
    });
  const target = join(dir, "game.mp4");
  const tape = join(dir, "play.json");
  await mkdir(tape);
  await assert.rejects(run(target, "--tape", tape), /regular JSON file/i);
  await rm(tape, { recursive: true });
  await writeFile(tape, "x".repeat(131073));
  await assert.rejects(run(target, "--tape", tape), /128 KiB/);
  await writeFile(tape, "{}");
  await assert.rejects(run(target, "--tape", tape), /invalid replay/i);
  await assert.rejects(run(target, "--tape", "https://example.org/input.json"), /Usage/);
  await assert.rejects(run(target, "--frames", "9999"), /duration/);
  await writeFile(target, "keep");
  await assert.rejects(run(target), /exist/i);
  assert.equal(await readFile(target, "utf8"), "keep");
  assert.deepEqual((await readdir(dir)).sort(), ["game.mp4", "play.json"]);
});

test("Only a complete same-origin frame for this recording reaches the encoder", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "crystal-frames-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, "demo"));
  await writeFile(join(dir, "demo", "index.html"), "<title>Game</title>");
  const sink = new PassThrough();
  const host = await recordServer(dir, "demo", 16, 1, sink);
  t.after(() => host.close());
  const { origin, path } = host;
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  const game = await fetch(`${origin}/demo/?paused`);
  assert.equal(await game.text(), "<title>Game</title>");
  assert.match(game.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(game.headers.get("cross-origin-embedder-policy"), "require-corp");
  function send({ method = "POST", url = path, size = 16, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
      const req = request(origin + url, { method, headers: { origin, ...headers } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on("error", reject);
      req.end(Buffer.alloc(size, 73));
    });
  }
  for (const request of [
    { method: "PUT" },
    { url: `${path}x` },
    { size: 15 },
    { size: 17 },
    { headers: { origin: "http://127.0.0.1:1" } },
    { headers: { host: "localhost:1" } },
  ])
    assert.ok((await send(request)) >= 400);
  assert.equal(sink.read(), null);
  assert.equal(await send(), 204);
  assert.deepEqual(sink.read(), Buffer.alloc(16, 73));
  assert.ok((await send()) >= 400);
  assert.equal(sink.read(), null);
});
