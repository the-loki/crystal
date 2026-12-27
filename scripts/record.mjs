import { execFile, spawn } from "node:child_process";
import { constants, existsSync } from "node:fs";
import { link, mkdtemp, open, rm, writeFile } from "node:fs/promises";
import { dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { build } from "esbuild";
import { withBrowser } from "./browser.mjs";
import { buildExamples, scenes } from "./examples.mjs";
import { movieOptions, mux, recordingMode, renderMix, sampleRate } from "./record-audio.mjs";
import { recordServer } from "./record-server.mjs";

const usage =
  "Usage: node scripts/record.mjs <scene> <new.mp4> [--audio] [--tape input.json] [--fps 30|60] [--size 2560x1440] [--frames N] [--encoder libx264|h264_nvenc]";

function localFile(path, ext) {
  return (
    extname(path).toLowerCase() === ext &&
    (isAbsolute(path) || !URL.canParse(path)) &&
    !/^[\\/]{2}/.test(path)
  );
}

export function options(args, names) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      audio: { type: "boolean" },
      size: { type: "string", default: "2560x1440" },
      fps: { type: "string", default: "60" },
      encoder: { type: "string", default: "libx264" },
      frames: { type: "string" },
      tape: { type: "string" },
    },
  });
  const [name, output] = positionals;
  const [width, height] = values.size.split("x").map(Number);
  const { encoder } = values;
  const frames = Number(values.frames);
  if (
    positionals.length !== 2 ||
    !names.includes(name) ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name) ||
    !localFile(output, ".mp4") ||
    (values.tape !== undefined && !localFile(values.tape, ".json")) ||
    !["30", "60"].includes(values.fps) ||
    !["libx264", "h264_nvenc"].includes(encoder) ||
    !/^\d{1,4}x\d{1,4}$/.test(values.size) ||
    ![width, height].every((n) => n >= 2 && n <= 4096 && n % 2 === 0) ||
    width * height > 4096 * 2160 ||
    (values.frames !== undefined && (!Number.isSafeInteger(frames) || frames < 1))
  )
    throw Error(usage);
  return {
    name,
    output,
    width,
    height,
    encoder,
    fps: Number(values.fps),
    ...(values.audio && { audio: true }),
    ...(frames && { frames }),
    ...(values.tape && { input: values.tape }),
  };
}

async function loadTape(path, name) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (!stat.isFile()) throw Error("Expected a regular JSON file");
    if (stat.size > 128 * 1024) throw Error("Replay exceeds 128 KiB");
    const bytes = Buffer.alloc(stat.size + 1);
    const { bytesRead } = await file.read(bytes);
    if (bytesRead !== stat.size) throw Error("Replay changed while reading");
    const tape = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, bytesRead)),
    );
    if (
      typeof tape?.scene !== "string" ||
      !tape.scene.startsWith(`${name}/`) ||
      !Number.isSafeInteger(tape.hz) ||
      tape.hz < 1 ||
      !Number.isInteger(tape.endTick) ||
      tape.endTick < 1 ||
      tape.endTick > 36_000 ||
      tape.endTick > 600 * tape.hz ||
      !Array.isArray(tape.events) ||
      !Array.isArray(tape.plugins)
    )
      throw Error("Invalid replay");
    return tape;
  } finally {
    await file.close();
  }
}

// Execute the entire loop on the page so the texture is copied before presentation.
async function capture({ tape, width, height, frames, stride, path, samples }) {
  async function invoke(id, args = {}) {
    const result = await window.crystal.invoke(id, args);
    if (!result.ok) throw Error(`${id} ${result.error.code}`);
    return result.value;
  }
  const { readPixels } = await import(new URL("./readback.js", location.href).href);
  const canvas = document.querySelector("canvas");
  if (canvas.width !== width || canvas.height !== height)
    throw Error(`Unexpected native canvas size ${canvas.width}x${canvas.height}`);
  const context = canvas.getContext("webgpu");
  const { device } = context.getConfiguration();
  if (samples && (await invoke("audio.status")).state !== "offline")
    throw Error("Expected a game with an offline mixer");
  let state = await invoke("replay.play", { tape, mode: "load" });
  if (!state.paused || state.tick !== 0 || !state.replay.active)
    throw Error("Expected a fresh paused replay");
  const streams = [];
  for (const id of ["stage.geometry.settle", "terrain.relief.settle"]) {
    if ((await window.crystal.describe(id)).ok) streams.push(id);
  }
  if (streams.length) {
    for (let i = 0; i < 12; i++) {
      await invoke("gpu.sample", { x: 0, y: 0 });
      for (const id of streams) await invoke(id);
    }
    const ready = await invoke("game.status");
    if (!ready.paused || ready.tick !== 0 || !ready.replay.active)
      throw Error("Warmup changed the replay");
  }
  for (let frame = 1; frame <= frames; frame++) {
    const tick = Math.min(frame * stride, tape.endTick);
    state = await invoke("game.step", { count: tick - state.tick });
    if (state.tick !== tick || !state.paused) throw Error("Unexpected replay step");
    const pixels = await readPixels(device, context.getCurrentTexture());
    if (pixels.width !== width || pixels.height !== height)
      throw Error("Canvas changed during recording");
    const data = pixels.data;
    let offset = 0;
    while (offset < data.length && !(data[offset] | data[offset + 1] | data[offset + 2]))
      offset += 4;
    if (offset === data.length) throw Error(`Black frame at tick ${tick}`);
    const response = await fetch(path, {
      method: "POST",
      mode: "same-origin",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      body: new Blob([data]),
    });
    if (!response.ok) throw Error(`Encoder rejected frame ${frame}`);
  }
  const gpu = await invoke("gpu.inspect");
  if (gpu.lost || gpu.issues.length || (await invoke("game.status")).lastError)
    throw Error("Rendering failed");
  return { tick: state.tick, adapter: gpu.adapter };
}

async function play(context, { origin, path }, settings) {
  const { name, width, height, frames, stride, tape, samples } = settings;
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width, height });
  await page.addInitScript(recordingMode, { samples, rate: sampleRate });
  await page.goto(`${origin}/${name}/?paused`, { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => document.documentElement.dataset.ready === "true" && !!window.crystal,
  );
  const result = await page.evaluate(capture, {
    tape,
    width,
    height,
    frames,
    stride,
    path,
    samples,
  });
  if (samples) result.audio = await page.evaluate(renderMix, { path, samples });
  if (errors.length) throw Error(errors[0]);
  return result;
}

function ffmpeg({ encoder, width, height, fps, signal }, target) {
  const quality =
    encoder === "libx264"
      ? ["-preset", "medium", "-crf", "16"]
      : ["-preset", "p6", "-rc", "vbr", "-cq", "16", "-b:v", "0"];
  return spawn(
    "ffmpeg",
    [
      "-nostdin",
      "-loglevel",
      "error",
      "-n",
      "-f",
      "rawvideo",
      "-pixel_format",
      "rgba",
      "-video_size",
      `${width}x${height}`,
      "-framerate",
      String(fps),
      "-i",
      "pipe:0",
      "-an",
      "-vf",
      "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709",
      "-c:v",
      encoder,
      ...quality,
      "-g",
      String(2 * fps),
      ...movieOptions,
      target,
    ],
    { stdio: ["pipe", "ignore", "inherit"], signal, killSignal: "SIGKILL" },
  );
}

async function encode(site, settings, target) {
  const { width, height, name, frames, samples, signal } = settings;
  const pcm = join(dirname(target), "mix.f32");
  const track = samples
    ? { bytes: samples * 8, save: (data) => writeFile(pcm, data, { flag: "wx", signal }) }
    : undefined;
  const child = ffmpeg(settings, target);
  const closed = new Promise((resolve) => child.once("close", resolve));
  let failure;
  child.on("error", (error) => {
    failure = error;
  });
  child.stdin.on("error", (error) => {
    failure ??= error;
  });
  try {
    const host = await recordServer(site, name, width * height * 4, frames, child.stdin, track);
    let result;
    try {
      result = await withBrowser((context) => play(context, host, settings), settings.signal);
    } finally {
      await host.close();
    }
    child.stdin.end();
    if ((await closed) !== 0) throw Error("ffmpeg encoding failed");
    const movie = samples ? join(dirname(target), "mixed.mp4") : target;
    if (samples) await mux(target, pcm, movie, signal);
    return { movie, result };
  } catch (error) {
    child.kill("SIGKILL");
    await closed;
    throw failure ?? error;
  }
}

async function verify(target, { width, height, fps, frames, signal, samples }) {
  const { stdout } = await promisify(execFile)(
    "ffprobe",
    [
      "-loglevel",
      "error",
      "-threads",
      "4",
      "-count_frames",
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      target,
    ],
    { signal, timeout: 120000 },
  );
  const { streams, format } = JSON.parse(stdout);
  const [video, audio] = streams;
  if (
    !format.format_name.split(",").includes("mp4") ||
    streams.length !== (samples ? 2 : 1) ||
    video.codec_name !== "h264" ||
    video.pix_fmt !== "yuv420p" ||
    video.width !== width ||
    video.height !== height ||
    video.avg_frame_rate !== `${fps}/1` ||
    Number(video.nb_read_frames) !== frames ||
    video.color_primaries !== "bt709" ||
    video.color_transfer !== "bt709" ||
    video.color_space !== "bt709" ||
    video.color_range !== "tv" ||
    !Number.isFinite(Number(video.duration)) ||
    Math.abs(Number(video.duration) - frames / fps) > 0.00001
  )
    throw Error("Encoded video does not match the replay");
  if (
    samples &&
    (audio.codec_name !== "aac" ||
      audio.channels !== 2 ||
      Number(audio.sample_rate) !== sampleRate ||
      Number(audio.start_time) !== 0 ||
      !(Number(audio.nb_read_frames) > 0) ||
      !(Math.abs(Number(audio.duration) - samples / sampleRate) <= 1024 / sampleRate))
  )
    throw Error("Encoded audio does not match the replay");
  return Number(video.duration);
}

async function main(args, signal) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const optionsForClip = options(args, scenes(root));
  const { name, output, width, height, fps, encoder } = optionsForClip;
  if (existsSync(output)) throw Error("Output already exists");
  const tape = await loadTape(
    optionsForClip.input ?? join(root, "examples/replays", `${name}.json`),
    name,
  );
  const stride = tape.hz / fps;
  const available = Math.ceil(tape.endTick / stride);
  const frames = optionsForClip.frames ?? available;
  if (!Number.isInteger(stride) || stride < 1 || frames > available)
    throw Error("Unsupported replay duration or rate");
  const dir = await mkdtemp(join(dirname(resolve(output)), ".crystal-record-"));
  const target = join(dir, "clip.mp4");
  const site = join(dir, "site");
  try {
    await buildExamples(site, { root, names: [name] });
    await build({
      entryPoints: [join(root, "packages/render/gpu/src/readback.ts")],
      outfile: join(site, name, "readback.js"),
      format: "esm",
    });
    signal.throwIfAborted();
    const samples = optionsForClip.audio ? frames * (sampleRate / fps) : 0;
    const settings = { ...optionsForClip, tape, frames, stride, signal, samples };
    const { movie, result } = await encode(site, settings, target);
    const duration = await verify(movie, settings);
    signal.throwIfAborted();
    await link(movie, output);
    console.log(
      JSON.stringify({ name, output, width, height, fps, encoder, frames, duration, ...result }),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const controller = new AbortController();
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.once(signal, () => controller.abort());
  try {
    await main(process.argv.slice(2), controller.signal);
  } catch (error) {
    console.error(controller.signal.aborted ? "Recording cancelled" : error.message);
    process.exitCode = controller.signal.aborted ? 130 : 1;
  }
}
