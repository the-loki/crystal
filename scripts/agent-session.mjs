import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

function request(id, method, params = {}) {
  return { jsonrpc: "2.0", id, method, params };
}

export function call(id, tool, args) {
  return request(id, "tools/call", { name: `crystal.${tool}`, arguments: args });
}

export async function connect(child, run) {
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })[
    Symbol.asyncIterator
  ]();
  let bytes = 0;
  async function send(message) {
    const input = `${JSON.stringify(message)}\n`;
    child.stdin.write(input);
    const line = await lines.next();
    assert.ok(!line.done, "MCP subprocess exited before responding");
    const reply = JSON.parse(line.value);
    assert.equal(reply.id, message.id);
    assert.equal(reply.error, undefined);
    bytes += Buffer.byteLength(input) + Buffer.byteLength(line.value) + 1;
    return reply.result;
  }
  const protocolVersion = "2025-11-25";
  const init = await send(
    request("init", "initialize", {
      clientInfo: { name: "crystal-test", version: "1" },
      capabilities: {},
      protocolVersion,
    }),
  );
  assert.equal(init.protocolVersion, protocolVersion);
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const { tools } = await send(request("tools", "tools/list"));
  assert.deepEqual(
    tools.map((tool) => tool.name),
    ["crystal.search", "crystal.describe", "crystal.invoke"],
  );
  const result = await run({ send, tools, bytes: () => bytes });
  child.stdin.end();
  assert.ok((await lines.next()).done, "Unexpected trailing output on MCP stdout");
  return result;
}

export async function session(scene, flags, run) {
  const work = await mkdtemp(join(tmpdir(), "crystal-live-test-"));
  try {
    const entry = fileURLToPath(new URL("./agent.mjs", import.meta.url));
    const child = spawn(process.execPath, ["--conditions=crystal", entry, scene, ...flags], {
      cwd: work,
      timeout: 60000,
      stdio: ["pipe", "pipe", "inherit"],
      env: { ...process.env, TMPDIR: work, TEMP: work, TMP: work },
    });
    const closed = once(child, "close");
    try {
      return await connect(child, run);
    } finally {
      if (!child.stdin.writableEnded) child.stdin.end();
      const [code] = await closed;
      assert.equal(code, 0, `${scene} MCP exit status`);
      assert.deepEqual(
        (await readdir(work)).filter((name) => name.startsWith("crystal-")),
        [],
      );
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
