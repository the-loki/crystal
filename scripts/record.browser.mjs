import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

const run = promisify(execFile);

test("An opted-in game exports late input and sound past three minutes without leaving scratch files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "crystal-long-replay-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scene = join(root, "examples", "trial");
  const dir = join(root, "output");
  await mkdir(scene, { recursive: true });
  await mkdir(dir);
  await cp("scripts", join(root, "scripts"), { recursive: true });
  for (const name of ["packages", "node_modules"])
    await symlink(resolve(name), join(root, name), "junction");
  await writeFile(join(scene, "package.json"), "{}");
  await writeFile(
    join(scene, "index.html"),
    '<canvas></canvas><script type="module" src="./main.js"></script>',
  );
  await writeFile(
    join(scene, "main.ts"),
    `
 import {createEngine,replayOperations,operation,schema} from "../../packages/runtime/engine/src/index.ts";
 import {Mixer,audioPlugin,sound} from "../../packages/gameplay/audio/src/index.ts";
 const engine=await createEngine(document.querySelector("canvas"),{hz:120});
 engine.resize(innerWidth,innerHeight);
 const mixer=new Mixer({context:window.crystalOfflineMix});
 mixer.add("impact",{kind:"impact"});
 let draws=0,pages=0;
 engine.use({
  name:"trial",
  operations:[...replayOperations(engine,{scene:"trial/v1",input:schema.enum(["impact"]),maxTicks:36000}),
   operation({id:"stage.geometry.settle",permission:"write",summary:"Wait for the trial surface",input:schema.object({}),run(){
    if(engine.tick!==0||draws===pages)throw Error("Request outside the warmup window");
    return ++pages;
   }})],
  systems:[{phase:"update",run({events,inputs}){for(const clip of inputs)events.emit(sound,{clip})}}],
  draw({encoder,view,tick}){
   if(tick===0)draws++;
   if(tick>0&&pages<8)throw Error("Missing opening geometry");
   const clearValue=[.2,tick%60/60,.4,1];
   encoder.beginRenderPass({colorAttachments:[{view,loadOp:"clear",storeOp:"store",clearValue}]}).end();
  }
 }).use(audioPlugin(mixer));
 window.crystal=engine.connect(["read","debug","write"]);
 document.documentElement.dataset.ready="true";`,
  );
  const tape = join(root, "trial.json");
  await writeFile(
    tape,
    JSON.stringify({
      scene: "trial/v1",
      hz: 120,
      seed: 1,
      plugins: ["trial", "audio"],
      endTick: 21720,
      events: [{ tick: 21601, inputs: ["impact"] }],
    }),
  );
  const movie = join(dir, "test.mp4");
  const { stdout } = await run(
    process.execPath,
    [
      "scripts/record.mjs",
      "trial",
      movie,
      "--tape",
      tape,
      "--audio",
      "--size",
      "32x18",
      "--fps",
      "30",
    ],
    { cwd: root, env: { ...process.env, TMPDIR: dir } },
  );
  const info = JSON.parse(stdout);
  assert.deepEqual(
    [info.tick, info.frames, info.duration, info.audio.samples],
    [21720, 5430, 181, 181 * 48000],
  );
  const { stdout: tail } = await run(
    "ffmpeg",
    ["-v", "error", "-ss", "180", "-i", movie, "-map", "0:a:0", "-f", "s16le", "pipe:1"],
    { encoding: "buffer" },
  );
  assert.ok(tail.some((_, i) => i % 4 === 0 && Math.abs(tail.readInt16LE(i)) > 500));
  assert.deepEqual(await readdir(dir), ["test.mp4"]);
});

// Validate the MP4 movie clock as well as the individual streams exposed by ffprobe.
async function checkMovieDuration(path, frames, fps) {
  const data = await readFile(path);
  const start = data.indexOf("mvhd");
  assert.ok(start > 0);
  const version = data[start + 4];
  assert.ok(version === 0 || version === 1);
  const scale = data.readUInt32BE(start + (version ? 24 : 16));
  const duration = version
    ? Number(data.readBigUInt64BE(start + 28))
    : data.readUInt32BE(start + 20);
  assert.equal(duration * fps, scale * frames);
}

test("A real 120 Hz table produces the requested number of moving, nonblack 30 fps frames", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "crystal-video-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const target = join(dir, "my clip.mp4");
  const { stdout } = await run(
    process.execPath,
    ["scripts/record.mjs", "pinball", target, "--size", "640x360", "--fps", "30", "--frames", "13"],
    { env: { ...process.env, TMPDIR: dir } },
  );
  const info = JSON.parse(stdout);
  assert.ok(!info.audio);
  assert.equal(info.tick, 52);
  assert.equal(info.frames, 13);
  assert.ok(Math.abs(info.duration - 13 / 30) < 0.00001);
  await checkMovieDuration(target, 13, 30);
  const probe = await run("ffprobe", [
    "-v",
    "error",
    "-show_streams",
    "-show_format",
    "-of",
    "json",
    target,
  ]);
  assert.equal(JSON.parse(probe.stdout).streams.length, 1);
  const {
    streams: [stream],
    format,
  } = JSON.parse(probe.stdout);
  assert.ok(format.format_name.split(",").includes("mp4"));
  assert.deepEqual(
    [stream.width, stream.height, stream.r_frame_rate, stream.nb_frames],
    [640, 360, "30/1", "13"],
  );
  assert.deepEqual(
    [stream.color_primaries, stream.color_transfer, stream.color_space, stream.color_range],
    ["bt709", "bt709", "bt709", "tv"],
  );
  const result = await run(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-i",
      target,
      "-vf",
      "scale=80:45:flags=area",
      "-pix_fmt",
      "rgb24",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    { encoding: "buffer" },
  );
  const bytes = 80 * 45 * 3;
  const pixels = result.stdout;
  assert.equal(pixels.length, 13 * bytes);
  for (let n = 0; n < 13; n++)
    assert.ok(pixels.subarray(n * bytes, (n + 1) * bytes).some((b) => b > 90));
  assert.notDeepEqual(pixels.subarray(0, bytes), pixels.subarray(-bytes));
  assert.deepEqual(await readdir(dir), ["my clip.mp4"]);
});

test("A custom tape ends on the last tick and a rejected player command leaves no partial movie", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "crystal-video-end-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const target = join(dir, "end.mp4");
  const input = join(dir, "custom.json");
  const tape = JSON.parse(await readFile("examples/replays/pinball.json", "utf8"));
  tape.endTick = 7;
  tape.events = tape.events.filter((e) => e.tick <= 7);
  const play = () =>
    run(
      process.execPath,
      ["scripts/record.mjs", "pinball", target, "--tape", input, "--size", "638x360", "--audio"],
      { env: { ...process.env, TMPDIR: dir } },
    );
  await writeFile(input, JSON.stringify(tape));
  const info = JSON.parse((await play()).stdout);
  assert.equal(info.tick, 7);
  assert.equal(info.frames, 4);
  assert.ok(Math.abs(info.duration - 4 / 60) < 0.00001);
  await checkMovieDuration(target, 4, 60);
  assert.equal(info.audio.samples, 3200);
  await rm(target);
  tape.events[0].inputs[0].key = "invalid";
  await writeFile(input, JSON.stringify(tape));
  await assert.rejects(play(), /replay.play/);
  assert.deepEqual(await readdir(dir), ["custom.json"]);
});

test("Interrupting a live recording removes the temporary movie and browser profile", {
  skip: process.platform === "win32",
}, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "crystal-video-stop-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const child = spawn(
    process.execPath,
    ["scripts/record.mjs", "tidelight", join(dir, "stop.mp4"), "--audio"],
    { env: { ...process.env, TMPDIR: dir }, stdio: "ignore" },
  );
  const closed = once(child, "close");
  try {
    for (let step = 0; step < 300; step++) {
      const work = (await readdir(dir)).find((name) => name.startsWith(".crystal-record-"));
      if (work && existsSync(join(dir, work, "clip.mp4"))) break;
      if (child.exitCode !== null || step === 299) assert.fail("Recording failed to start");
      await delay(100);
    }
    child.kill("SIGINT");
    assert.notEqual((await closed)[0], 0);
    assert.deepEqual(await readdir(dir), []);
  } finally {
    if (child.exitCode === null) child.kill("SIGKILL");
    await closed;
  }
});

test("An offline game mix is stereo, synchronized and independent of the frame rate", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "crystal-soundtrack-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  async function clip(name, fps) {
    const target = join(dir, `${name}-${fps}.mp4`);
    const { stdout } = await run(
      process.execPath,
      [
        "scripts/record.mjs",
        name,
        target,
        "--audio",
        "--size",
        "640x360",
        "--fps",
        String(fps),
        "--frames",
        String(fps),
      ],
      { env: { ...process.env, TMPDIR: dir } },
    );
    const info = JSON.parse(stdout);
    assert.equal(info.frames, fps);
    assert.equal(info.duration, 1);
    assert.equal(info.tick, name === "pinball" ? 120 : 60);
    assert.equal(info.audio.samples, 48000);
    assert.ok(info.audio.peak > 0.03 && info.audio.peak <= 0.95);
    const probe = await run("ffprobe", ["-v", "error", "-show_streams", "-of", "json", target]);
    const { streams } = JSON.parse(probe.stdout);
    assert.deepEqual(
      streams.map((s) => s.codec_name),
      ["h264", "aac"],
    );
    const sound = streams[1];
    assert.equal(sound.sample_rate, "48000");
    assert.equal(sound.channels, 2);
    assert.equal(Number(sound.start_time), 0);
    assert.ok(Math.abs(Number(sound.duration) - 1) < 1 / 60);
    const { stdout: pcm } = await run(
      "ffmpeg",
      ["-v", "error", "-i", target, "-map", "0:a:0", "-f", "s16le", "pipe:1"],
      { encoding: "buffer" },
    );
    assert.ok(pcm.length >= 48000 * 4);
    let energy = 0,
      side = 0;
    for (let index = 0; index < 48000 * 4; index += 4) {
      const left = pcm.readInt16LE(index),
        right = pcm.readInt16LE(index + 2);
      energy += left ** 2 + right ** 2;
      side += Math.abs(left - right);
    }
    assert.ok(energy > 48000 * 100 ** 2 && side > 48000 * 10);
    await rm(target);
    return pcm;
  }
  await clip("momiji", 30);
  await clip("pinball", 60);
  await clip("heliograph", 60);
  const first = await clip("tidelight", 30);
  const second = await clip("tidelight", 60);
  assert.ok(first.equals(second));
  assert.deepEqual(await readdir(dir), []);
});
