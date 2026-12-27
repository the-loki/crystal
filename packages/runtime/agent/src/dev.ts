import type { Agent } from "./catalog.ts";
import { heartbeat, localOrigin, replyLimit } from "./pairing.ts";
import { restrict } from "./restrict.ts";
import { failure, type Result } from "./result.ts";

type Request =
  | { id: number; method: "search"; input: Parameters<Agent["search"]>[0] }
  | { id: number; method: "describe"; name: string }
  | { id: number; method: "invoke"; name: string; args: unknown; revision: number };

function localAddress(code: string) {
  const matched = /^([1-9]\d{0,4})\.([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/.exec(
    code.trim(),
  );
  if (!matched || Number(matched[1]) < 1024 || Number(matched[1]) > 65535)
    throw Error("Invalid local pairing code");
  return { base: `http://127.0.0.1:${matched[1]}`, code: matched[2] };
}

export async function connectLive(agent: Agent, invitation: string) {
  if (typeof window === "undefined" || window.top !== window || !localOrigin(location.origin))
    throw Error("Pair only a local top-level development page");
  const { base, code } = localAddress(invitation);
  const controller = new AbortController();
  const { signal } = controller;
  const request = (path: string, key: string, body: string) =>
    fetch(base + path, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal:
        path === "/close"
          ? AbortSignal.timeout(2000)
          : AbortSignal.any([signal, AbortSignal.timeout(2 * heartbeat)]),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body,
    });
  const response = await request("/pair", code, "{}");
  if (!response.ok) throw Error("Local pairing was declined or expired");
  const { token, timeoutMs } = await response.json();
  const local = restrict(agent, ["read", "debug", "write"]);
  async function answer(message: Request) {
    const { id, method } = message;
    let result: Result<unknown>;
    if (method === "search") result = await local.search(message.input);
    else if (method === "describe") result = await local.describe(message.name);
    else if (method === "invoke" && Number.isSafeInteger(message.revision))
      result = await local.invoke(message.name, message.args, message.revision);
    else throw Error("Unsupported developer request");
    const wire = JSON.stringify({ id, result });
    if (new TextEncoder().encode(wire).length <= replyLimit) return wire;
    return JSON.stringify({
      id,
      result: failure("INVALID_RESULT", "Reply too large. Check the scene before retrying."),
    });
  }
  function close() {
    if (signal.aborted) return;
    controller.abort();
    void request("/close", token, "{}").catch(() => {});
  }
  async function run() {
    let body = "{}";
    try {
      while (!signal.aborted) {
        const next = await request("/poll", token, body);
        if (!next.ok) break;
        if (next.status === 204) {
          body = "{}";
          continue;
        }
        const message = await next.json();
        if (signal.aborted) break;
        const timer = setTimeout(close, timeoutMs);
        try {
          body = await answer(message);
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      // A lost reply may have committed a write. A new session requires a new pairing.
    } finally {
      close();
    }
  }
  window.addEventListener("pagehide", close, { signal });
  const closed = new Promise<void>((resolve) =>
    signal.addEventListener("abort", () => resolve(), { once: true }),
  );
  void run();
  return { close, closed };
}
