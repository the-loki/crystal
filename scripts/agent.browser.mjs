import assert from "node:assert/strict";
import "./agent-dev.browser.mjs";
import { test } from "node:test";
import { coverage } from "./agent-coverage.mjs";
import { call, session } from "./agent-session.mjs";

async function launch(flags, calls) {
  return session("tidelight", flags, async ({ send }) => {
    const replies = {};
    for (const message of calls) replies[message.id] = await send(message);
    return replies;
  });
}

test("The live scene defaults to a paused, read-only connection", async () => {
  const result = await launch(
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

test("Debug access returns one bounded PNG and cannot move the game clock", async () => {
  const result = await launch(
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

test("GPU timing uses explicit debug access and links real scene passes without advancing the game", async () => {
  const result = await launch(
    ["--debug", "--gpu-timing"],
    [
      call("configure", "invoke", {
        id: "trace.configure",
        args: { enabled: true, gpu: true, every: 2, gpuSlots: 16 },
      }),
      call("sample", "invoke", { id: "gpu.sample", args: { x: 0, y: 0 } }),
      call("write", "invoke", { id: "game.step" }),
      call("preview", "invoke", { id: "gpu.preview", args: { maxWidth: 8, maxHeight: 8 } }),
      call("detail", "invoke", { id: "trace.frame", args: { sequence: 1 } }),
      call("disable", "invoke", { id: "trace.configure", args: { enabled: false } }),
    ],
  );
  const { gpu: mode, gpuSlots } = result.configure.structuredContent.value;
  assert.equal(gpuSlots, mode === "available" ? 16 : 0);
  assert.equal(result.disable.structuredContent.value.gpuSlots, 0);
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

test("Write access can collect a shell using the real ECS without debug access", async () => {
  const result = await launch(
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

test("A debug client with write access can compare the frames before and after a fixed step", async () => {
  const frame = { id: "gpu.preview", args: { maxWidth: 480, maxHeight: 320 } };
  const result = await launch(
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

test("Every scene operation is discoverable, authorized and exercised, including replay in a fresh process", async () => {
  const report = await coverage();
  assert.ok(report.toolBytes <= 2048);
  assert.ok(report.scenes.length >= 3);
  assert.deepEqual(report.taa, { discovered: 3, described: 3, exercised: 3, denied: 4 });
  assert.deepEqual(report.tsr, report.taa);
  for (const row of report.scenes) {
    assert.equal(row.discovered, row.described);
    assert.equal(row.described, row.exercised);
    assert.ok(row.paired >= 1);
    assert.equal(row.denied, 2 * (row.debug + row.write) + row.paired);
    assert.equal(row.playbackTicks, 16);
    assert.ok(row.firstBytes > row.repeatBytes && row.repeatBytes > 0);
  }
});
