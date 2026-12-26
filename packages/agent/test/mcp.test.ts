import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { fileURLToPath } from "node:url";

function rpc(id: number | string, method: string, params: object = {}) {
  return { jsonrpc: "2.0", id, method, params };
}

const handshake = [
  rpc(1, "initialize", {
    clientInfo: { name: "test", version: "1.0" },
    capabilities: {},
    protocolVersion: "2025-11-25",
  }),
  { jsonrpc: "2.0", method: "notifications/initialized" },
];

async function exchange(t: TestContext, messages: unknown[]) {
  const cwd = await mkdtemp(join(tmpdir(), "crystal-mcp-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const entry = fileURLToPath(new URL("./server.ts", import.meta.url));
  const input = `${messages
    .map((message) => (typeof message === "string" ? message : JSON.stringify(message)))
    .join("\n")}\n`;
  const result = spawnSync(process.execPath, ["--conditions=crystal", entry], {
    cwd,
    input,
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

test("A stdio MCP client can initialize, ping and list exactly three tools", async (t) => {
  const replies = await exchange(t, [...handshake, rpc(2, "ping"), rpc(3, "tools/list")]);
  assert.deepEqual(
    replies.map((reply) => reply.id),
    [1, 2, 3],
  );
  assert.equal(replies[0].result.protocolVersion, "2025-11-25");
  assert.deepEqual(replies[0].result.capabilities, { tools: {} });
  assert.deepEqual(replies[1], { jsonrpc: "2.0", id: 2, result: {} });
  const tools = replies[2].result.tools;
  assert.deepEqual(
    tools.map((tool: { name: string }) => tool.name),
    ["crystal.search", "crystal.describe", "crystal.invoke"],
  );
  assert.doesNotMatch(JSON.stringify(tools), /demo.echo/);
});

function call(id: string, tool: string, args: object) {
  return rpc(id, "tools/call", { name: `crystal.${tool}`, arguments: args });
}

test("Tool calls round trip in stdio with independent protocol and operation errors", async (t) => {
  const [, search, describe, invalid, missing, executed, unknown] = await exchange(t, [
    ...handshake,
    call("a", "search", { query: "echo" }),
    call("b", "describe", { id: "demo.echo" }),
    call("c", "invoke", { id: "demo.echo", args: { text: false } }),
    call("d", "invoke", { id: "hidden.write" }),
    call("e", "invoke", { id: "demo.echo", args: { text: "line\n二" } }),
    call("f", "unsupported", {}),
  ]);
  assert.equal(search.result.structuredContent.value.items[0].id, "demo.echo");
  assert.equal(describe.result.structuredContent.value.input.properties.text.maxLength, 16);
  assert.equal(invalid.result.isError, true);
  assert.equal(invalid.result.structuredContent.error.path, "/args/text");
  assert.equal(missing.result.structuredContent.error.code, "NOT_FOUND");
  assert.equal(executed.result.isError, false);
  assert.deepEqual(executed.result.structuredContent, { ok: true, value: { text: "line\n二" } });
  assert.deepEqual(JSON.parse(executed.result.content[0].text), executed.result.structuredContent);
  assert.equal(unknown.error.code, -32602);
});

test("Malformed lines and handshake errors stay isolated from later calls", async (t) => {
  const messages = [
    "{",
    rpc(2, "tools/list"),
    rpc(3, "initialize", {}),
    handshake[0],
    rpc(4, "tools/list"),
    handshake[1],
    rpc(5, "no.method"),
    rpc(6, "tools/list", { cursor: "unknown" }),
    rpc(7, "tools/call", { name: "crystal.search", arguments: [] }),
    call("bad", "invoke", { id: "demo.echo", args: { text: "hi" }, permission: "write" }),
    { jsonrpc: "2.0", method: "tools/call", params: { name: "crystal.search" } },
    rpc(8, "ping"),
  ];
  const replies = await exchange(t, messages);
  assert.deepEqual(
    replies.map((response) => response.error?.code),
    [-32700, -32002, -32602, undefined, -32002, -32601, -32602, -32602, undefined, undefined],
  );
  assert.equal(replies[8].result.structuredContent.error.path, "/permission");
  assert.deepEqual(replies[9].result, {});
});

test("A browser-hosted connection keeps its tool definitions fixed as modules come and go", async () => {
  const { Catalog, createMcpHandler, operation, schema: s } = await import("@crystal/agent");
  const catalog = new Catalog();
  const handle = createMcpHandler(catalog.connect(["read"]));
  for (const message of handshake) await handle(message);
  const list = () => handle(rpc(2, "tools/list"));
  const before = await list();
  const unload = catalog.install(
    Array.from({ length: 1000 }, (_, index) =>
      operation({
        id: `demo.op${index}`,
        summary: "Inspect",
        permission: "read",
        input: s.object({}),
        run: () => index,
      }),
    ),
  );
  assert.deepEqual(await list(), before);
  const describe = () => handle(call("abc", "describe", { id: "demo.op999" }));
  const active = await describe();
  assert.ok(active && "result" in active);
  assert.match(JSON.stringify(active.result), /demo.op999/);
  unload();
  assert.match(JSON.stringify(await describe()), /NOT_FOUND/);
  assert.deepEqual(await list(), before);
});

test("PNG previews appear once as image content with small text and structured metadata", async (t) => {
  const [, preview] = await exchange(t, [
    ...handshake,
    call("view", "invoke", { id: "demo.preview" }),
  ]);
  const { content, structuredContent, isError } = preview.result;
  assert.equal(isError, false);
  const [image, text] = content;
  assert.equal(image.type, "image");
  assert.equal(image.mimeType, "image/png");
  assert.equal(Buffer.from(image.data, "base64").toString("ascii", 1, 4), "PNG");
  assert.deepEqual(structuredContent, {
    ok: true,
    value: { type: "image", mimeType: "image/png", width: 1, height: 1 },
  });
  assert.equal(text.type, "text");
  assert.deepEqual(JSON.parse(text.text), structuredContent);
  assert.equal(JSON.stringify(preview).split(image.data).length, 2);
});

test("MCP can search and describe operations through an asynchronous page bridge", async () => {
  const { Catalog, createMcpHandler, operation, schema: s } = await import("@crystal/agent");
  const catalog = new Catalog();
  catalog.install([
    operation({
      id: "play.read",
      permission: "read",
      summary: "Read",
      input: s.object({}),
      run: () => 1,
    }),
  ]);
  const source = catalog.connect(["read"]);
  const handle = createMcpHandler({
    search: async (options) => source.search(options),
    describe: async (id) => source.describe(id),
    invoke: source.invoke,
  });
  for (const message of handshake) await handle(message);
  for (const [method, args] of [
    ["search", {}],
    ["describe", { id: "play.read" }],
  ] as const) {
    const result = await handle(call(method, method, args));
    assert.match(JSON.stringify(result), /play.read/);
  }
});

test("An asynchronous transport failure stays local to its request", async () => {
  const { Catalog, createMcpHandler } = await import("@crystal/agent");
  const handle = createMcpHandler({
    ...new Catalog().connect(),
    invoke: async () => {
      throw Error("private bridge details");
    },
  });
  for (const message of handshake) await handle(message);
  const reply = await handle(call("remote", "invoke", { id: "scene.read" }));
  assert.match(JSON.stringify(reply), /EXECUTION_FAILED/);
  assert.doesNotMatch(JSON.stringify(reply), /private bridge details/);
  assert.deepEqual(await handle(rpc("next", "ping")), { jsonrpc: "2.0", id: "next", result: {} });
});
