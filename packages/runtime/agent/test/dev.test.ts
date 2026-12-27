import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { openLive } from "../src/live.ts";

const origin = "http://127.0.0.1:51232";

test("Live tools require an explicit local page origin and cannot request external access", async () => {
  for (const value of [
    "*",
    "null",
    "http://192.0.2.3:5173",
    "https://example.org",
    "http://localhost:4173/game",
    "http://127.0.0.1:5173/?p=3",
  ]) {
    await assert.rejects(openLive({ origin: value }), /origin/i);
  }
  await assert.rejects(openLive({ origin, grants: ["external" as "read"] }), /permission/i);
});

async function session(t: TestContext, grants: ("read" | "debug" | "write")[] = ["read"]) {
  const local = await openLive({ origin, grants, timeoutMs: 450 });
  t.after(() => local.close());
  const [port, token] = local.invitation.split(".");
  const base = `http://127.0.0.1:${port}`;
  const send = (path: string, key = token, body: unknown = {}, from = origin) =>
    fetch(base + path, {
      method: "POST",
      headers: { origin: from, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return { ...local, base, send };
}

test("A pairing code is single-use, scoped to the selected origin and exchanged before commands", async (t) => {
  const { agent, base, send } = await session(t);
  const first = await agent.search();
  assert.ok(!first.ok && first.error.code === "EXECUTION_FAILED");
  assert.equal((await fetch(`${base}/pair`)).status, 403);
  assert.equal((await send("/pair", undefined, {}, "http://127.0.0.1:51233")).status, 403);
  assert.equal((await send("/pair", "invalid")).status, 403);
  assert.equal((await send("/other")).status, 403);
  const paired = await send("/pair");
  assert.equal(paired.status, 200);
  assert.equal(paired.headers.get("access-control-allow-origin"), origin);
  const { token } = await paired.json();
  assert.equal((await send("/pair")).status, 403);
  assert.equal((await send("/poll")).status, 403);
  const result = agent.search({ query: "custom" });
  const command = await (await send("/poll", token)).json();
  assert.deepEqual(command, { id: 1, method: "search", input: { query: "custom" } });
  const wait = send("/poll", token, {
    id: 1,
    result: { ok: true, value: { revision: 7, items: [] } },
  });
  assert.deepEqual(await result, { ok: true, value: { revision: 7, items: [] } });
  assert.equal((await send("/close", token)).status, 204);
  assert.equal((await wait).status, 410);
  assert.equal((await send("/pair")).status, 403);
});

test("A missing reply times out once and cannot be delivered to a different session", async (t) => {
  const { agent, send } = await session(t);
  const { token } = await (await send("/pair")).json();
  const pending = agent.search();
  const command = await (await send("/poll", token)).json();
  assert.equal(command.id, 1);
  assert.equal((await send("/poll", token)).status, 403);
  const result = await pending;
  assert.ok(!result.ok && result.error.code === "EXECUTION_FAILED");
  assert.equal(
    (await send("/poll", token, { id: 1, result: { ok: true, value: { revision: 1, items: [] } } }))
      .status,
    403,
  );
  assert.equal((await send("/pair")).status, 403);
});

test("One lost write response fails the pending request and never dispatches it twice", async (t) => {
  const { agent, send } = await session(t, ["write"]);
  const { token } = await (await send("/pair")).json();
  const pending = agent.invoke("demo.add", { amount: 4 });
  const detail = await (await send("/poll", token)).json();
  assert.equal(detail.method, "describe");
  const result = { ok: true, value: { id: "demo.add", revision: 19, permission: "write" } };
  const write = await (await send("/poll", token, { id: detail.id, result })).json();
  assert.deepEqual(write, {
    id: 2,
    method: "invoke",
    name: "demo.add",
    revision: 19,
    args: { amount: 4 },
  });
  assert.equal((await send("/poll", token)).status, 403);
  const reply = await pending;
  assert.ok(!reply.ok && reply.error.code === "EXECUTION_FAILED");
  assert.equal((await send("/poll", token)).status, 403);
});

test("An unpaired process expires without accepting a later invitation", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { agent, send } = await session(t);
  t.mock.timers.tick(120001);
  t.mock.timers.reset();
  assert.equal((await send("/pair")).status, 403);
  const reply = await agent.search();
  assert.ok(!reply.ok && /Restart/.test(reply.error.message));
});
