import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type ServerResponse } from "node:http";
import { buffer } from "node:stream/consumers";
import type { Optional } from "@crystal/core";
import type { McpAgent } from "./mcp.ts";
import { commandLimit, heartbeat, localOrigin, replyLimit } from "./pairing.ts";
import { restrict } from "./restrict.ts";
import { failure, type Result } from "./result.ts";
import { isRecord } from "./schema.ts";

export interface SessionOptions {
  origin: string;
  grants?: readonly ("read" | "debug" | "write")[];
  timeoutMs?: number;
}

function json(response: ServerResponse, message: string) {
  response.writeHead(200, { "Content-Type": "application/json" }).end(message);
}

interface Command {
  id: number;
  wire: string;
  sent: boolean;
  complete(value: Result<unknown>): void;
}

function channel(timeout: number) {
  let paired = false,
    closed = false,
    sequence = 0;
  let pending: Optional<Command>, waiting: Optional<ServerResponse>;
  function stop() {
    closed = true;
    waiting?.writeHead(410).end();
    waiting = undefined;
    pending?.complete(
      failure("EXECUTION_FAILED", "Browser connection lost. Check the scene before retrying."),
    );
  }
  function deliver() {
    if (!pending || pending.sent || !waiting) return;
    pending.sent = true;
    json(waiting, pending.wire);
    waiting = undefined;
  }
  function poll(body: unknown, res: ServerResponse) {
    if (closed || !paired || waiting || !isRecord(body)) return false;
    if (pending?.sent) {
      if (body.id !== pending.id || !isRecord(body.result) || typeof body.result.ok !== "boolean")
        return false;
      pending.complete(body.result as Result<unknown>);
    } else if (Object.keys(body).length) return false;
    waiting = res;
    const timer = setTimeout(() => {
      if (waiting === res) {
        waiting = undefined;
        res.writeHead(204).end();
      }
    }, heartbeat);
    res.once("close", () => {
      clearTimeout(timer);
      if (waiting === res) stop();
    });
    deliver();
    return true;
  }
  function ask<T>(method: keyof McpAgent, payload: object): Promise<Result<T>> {
    if (closed || !paired || pending)
      return Promise.resolve(
        failure(
          "EXECUTION_FAILED",
          closed ? "Restart the local pairing session." : "Pair one local browser session first.",
        ),
      );
    const id = ++sequence;
    const wire = JSON.stringify({ id, method, ...payload });
    if (Buffer.byteLength(wire) > commandLimit)
      return Promise.resolve(
        failure("INVALID_ARGUMENT", "Command exceeds the local bridge limit."),
      );
    return new Promise((resolve) => {
      const timer = setTimeout(stop, timeout);
      pending = {
        id,
        wire,
        sent: false,
        complete(value) {
          clearTimeout(timer);
          pending = undefined;
          resolve(value as Result<T>);
        },
      };
      deliver();
    });
  }
  const agent: McpAgent = {
    search: (input = {}) => ask("search", { input }),
    describe: (id) => ask("describe", { name: id }),
    invoke: (id, args, revision) => ask("invoke", { name: id, args, revision }),
  };
  return {
    agent,
    stop,
    poll,
    pair() {
      if (closed || paired) return false;
      paired = true;
      return true;
    },
  };
}

export async function openLive({ origin, grants = ["read"], timeoutMs = 15000 }: SessionOptions) {
  if (!localOrigin(origin)) throw Error("Expected an exact local origin");
  if (grants.some((grant) => !["read", "debug", "write"].includes(grant)))
    throw Error("Invalid live permission");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 120000)
    throw RangeError("Invalid timeout");
  const link = channel(timeoutMs);
  const code = randomUUID(),
    token = randomUUID();
  const server = createServer({ headersTimeout: 5000, requestTimeout: 15000 }, async (req, res) => {
    const deny = () => res.writeHead(403).end();
    const headers = req.headers;
    const path = req.url;
    if (
      headers.host !== host ||
      headers.origin !== origin ||
      !path ||
      !["/pair", "/poll", "/close"].includes(path)
    )
      return deny();
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "OPTIONS") {
      res
        .writeHead(204, {
          "Access-Control-Allow-Methods": "POST",
          "Access-Control-Allow-Headers": "authorization, content-type",
          "Access-Control-Max-Age": 600,
        })
        .end();
      return;
    }
    const length = Number(headers["content-length"]);
    if (
      req.method !== "POST" ||
      headers.authorization !== `Bearer ${path === "/pair" ? code : token}` ||
      headers["content-type"] !== "application/json" ||
      headers["content-encoding"] ||
      !Number.isInteger(length) ||
      length < 2 ||
      length > (path === "/poll" ? replyLimit : 2)
    )
      return deny();
    try {
      const data = await buffer(req);
      if (data.length !== length) return deny();
      const body = JSON.parse(data.toString("utf8"));
      if (path === "/pair") {
        if (!link.pair()) return deny();
        clearTimeout(expiry);
        return json(res, JSON.stringify({ token, timeoutMs }));
      }
      if (path === "/close") {
        link.stop();
        res.writeHead(204).end();
      } else if (!link.poll(body, res)) deny();
    } catch {
      deny();
    }
  });
  server.setTimeout(2 * heartbeat);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Expected a loopback port");
  const host = `127.0.0.1:${address.port}`;
  const expiry = setTimeout(link.stop, 120000);
  return {
    invitation: `${address.port}.${code}`,
    agent: restrict(link.agent, grants),
    stop: link.stop,
    async close() {
      clearTimeout(expiry);
      link.stop();
      const stopped = once(server, "close");
      server.close();
      server.closeAllConnections();
      await stopped;
    },
  };
}
