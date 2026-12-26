import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

function request(id, method, params = {}) {
  return { jsonrpc: "2.0", id, method, params };
}
function call(id, tool, args) {
  return request(id, "tools/call", { name: `crystal.${tool}`, arguments: args });
}
async function launch(t, flags, calls, scene = "tidelight") {
  const work = await mkdtemp(join(tmpdir(), "crystal-live-test-"));
  t.after(() => rm(work, { recursive: true, force: true }));
  const messages = [
    request("init", "initialize", {
      clientInfo: { name: "crystal-test", version: "1" },
      capabilities: {},
      protocolVersion: "2025-11-25",
    }),
    { jsonrpc: "2.0", method: "notifications/initialized" },
    request("tools", "tools/list"),
    ...calls,
  ];
  const input = `${messages.map((message) => JSON.stringify(message)).join("\n")}\n`;
  const entry = fileURLToPath(new URL("./agent.mjs", import.meta.url));
  const result = spawnSync(process.execPath, ["--conditions=crystal", entry, scene, ...flags], {
    cwd: work,
    input,
    encoding: "utf8",
    timeout: 60000,
    maxBuffer: 2 ** 21,
    env: { ...process.env, TMPDIR: work, TEMP: work, TMP: work },
  });
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.deepEqual(
    lines.map((reply) => reply.id),
    ["init", "tools", ...calls.map((call) => call.id)],
  );
  assert.deepEqual(
    lines[1].result.tools.map((tool) => tool.name),
    ["crystal.search", "crystal.describe", "crystal.invoke"],
  );
  const leftovers = (await readdir(work)).filter((name) => name.startsWith("crystal-"));
  assert.deepEqual(leftovers, []);
  return Object.fromEntries(lines.map((line) => [line.id, line.result]));
}

test("The live scene defaults to a paused, read-only connection", async (t) => {
  const result = await launch(
    t,
    [],
    [
      call("search", "search", { query: "tide." }),
      call("preview", "describe", { id: "gpu.preview" }),
      call("write", "invoke", { id: "game.step" }),
      call("game", "invoke", { id: "game.status" }),
    ],
  );
  assert.deepEqual(
    result.search.structuredContent.value.items.map((op) => op.id),
    ["tide.status"],
  );
  assert.equal(result.preview.structuredContent.error.code, "NOT_FOUND");
  assert.equal(result.write.structuredContent.error.code, "NOT_FOUND");
  assert.equal(result.game.structuredContent.value.tick, 0);
  assert.equal(result.game.structuredContent.value.paused, true);
});

test("Debug access returns one bounded PNG and cannot move the game clock", async (t) => {
  const result = await launch(
    t,
    ["--debug"],
    [
      call("preview", "invoke", { id: "gpu.preview", args: { maxWidth: 160, maxHeight: 90 } }),
      call("write", "invoke", { id: "game.step" }),
      call("game", "invoke", { id: "game.status" }),
    ],
  );
  const preview = result.preview;
  const image = preview.content.find((block) => block.type === "image");
  assert.equal(image.mimeType, "image/png");
  const png = Buffer.from(image.data, "base64");
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const { width, height } = preview.structuredContent.value;
  assert.equal(png.readUInt32BE(16), width);
  assert.equal(png.readUInt32BE(20), height);
  assert.deepEqual([width, height], [144, 90]);
  assert.equal(JSON.stringify(preview).split(image.data).length, 2);
  assert.equal(result.write.structuredContent.error.code, "NOT_FOUND");
  assert.equal(result.game.structuredContent.value.tick, 0);
});

test("GPU timing uses explicit debug access and links real scene passes without advancing the game", async (t) => {
  const result = await launch(
    t,
    ["--debug", "--gpu-timing"],
    [
      call("configure", "invoke", {
        id: "trace.configure",
        args: { enabled: true, gpu: true, every: 2 },
      }),
      call("sample", "invoke", { id: "gpu.sample", args: { x: 0, y: 0 } }),
      call("write", "invoke", { id: "game.step" }),
      call("preview", "invoke", { id: "gpu.preview", args: { maxWidth: 8, maxHeight: 8 } }),
      call("detail", "invoke", { id: "trace.frame", args: { sequence: 1 } }),
      call("disable", "invoke", { id: "trace.configure", args: { enabled: false } }),
    ],
  );
  const mode = result.configure.structuredContent.value.gpu;
  assert.equal(result.write.structuredContent.error.code, "NOT_FOUND");
  assert.equal(result.disable.structuredContent.value.gpu, "disabled");
  const { summary, gpuPasses } = result.detail.structuredContent.value;
  assert.equal(summary.tick, 0);
  if (mode === "unsupported") {
    assert.equal(summary.gpu.status, mode);
    return;
  }
  assert.equal(mode, "available");
  assert.equal(summary.gpu.status, "ready");
  assert.ok(gpuPasses.some((p) => p.name === "2d sprites" && typeof p.ms === "number"));
});

test("Write access can collect a shell using the real ECS without debug access", async (t) => {
  const result = await launch(
    t,
    ["--write"],
    [
      call("aim", "invoke", { id: "tide.aim", args: { x: 355, y: 140 } }),
      call("tick", "invoke", { id: "game.step", args: { count: 80 } }),
      call("dive", "invoke", { id: "tide.status" }),
      call("preview", "invoke", { id: "gpu.preview" }),
    ],
  );
  assert.equal(result.aim.structuredContent.value.queued, true);
  assert.equal(result.tick.structuredContent.value.tick, 80);
  assert.equal(result.dive.structuredContent.value.collected, 1);
  assert.equal(result.preview.structuredContent.error.code, "NOT_FOUND");
});

test("A debug client with write access can compare the frames before and after a fixed step", async (t) => {
  const frame = { id: "gpu.preview", args: { maxWidth: 480, maxHeight: 320 } };
  const result = await launch(
    t,
    ["--write", "--debug"],
    [
      call("before", "invoke", frame),
      call("aim", "invoke", { id: "tide.aim", args: { x: 355, y: 140 } }),
      call("step", "invoke", { id: "game.step", args: { count: 80 } }),
      call("after", "invoke", frame),
      call("clock", "invoke", { id: "game.status" }),
    ],
  );
  const before = result.before.content[0],
    after = result.after.content[0];
  assert.equal(before.type, "image");
  assert.equal(after.type, "image");
  assert.notEqual(after.data, before.data);
  assert.equal(result.clock.structuredContent.value.tick, 80);
});

for (const [scene, action, args, state] of [
  ["tidelight", "tide.aim", { x: 355, y: 140 }, "tide.status"],
  ["pinball", "pinball.input", { key: "launch", down: true }, "pinball.state"],
  ["momiji", "garden.focus", { site: 1 }, "garden.state"],
]) {
  test(`Two independent MCP sessions can replay a checked input in ${scene}`, async (t) => {
    const first = await launch(
      t,
      ["--write"],
      [
        call("begin", "invoke", { id: "replay.start" }),
        call("advance", "invoke", { id: "game.step", args: { count: 2 } }),
        call("act", "invoke", { id: action, args }),
        ...(scene === "momiji"
          ? [call("occlude", "invoke", { id: "garden.occlusion", args: { enabled: true } })]
          : []),
        call("advance2", "invoke", { id: "game.step", args: { count: 14 } }),
        call("end", "invoke", { id: "replay.finish" }),
        call("state", "invoke", { id: state }),
      ],
      scene,
    );
    assert.ok(first.begin.structuredContent.ok);
    assert.ok(first.state.structuredContent.ok);
    const tape = first.end.structuredContent.value;
    assert.equal(tape.scene, `${scene}/v1`);
    assert.equal(tape.endTick, 16);
    assert.deepEqual(
      tape.events.map((row) => row.tick),
      [3],
    );
    const invalid = { ...tape, events: [{ tick: 1, inputs: [{ type: "not-approved" }] }] };
    const second = await launch(
      t,
      ["--write"],
      [
        call("bad", "invoke", { id: "replay.play", args: { tape: invalid } }),
        call("before", "invoke", { id: "game.status" }),
        call("play", "invoke", { id: "replay.play", args: { tape } }),
        call("state", "invoke", { id: state }),
      ],
      scene,
    );
    assert.equal(second.bad.structuredContent.error.code, "INVALID_ARGUMENT");
    assert.equal(second.before.structuredContent.value.tick, 0);
    assert.equal(second.play.structuredContent.value.tick, 16);
    assert.equal(second.play.structuredContent.value.paused, true);
    assert.deepEqual(second.state.structuredContent, first.state.structuredContent);
  });
}
