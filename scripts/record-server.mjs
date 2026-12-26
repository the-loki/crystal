import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { realpath } from "node:fs/promises";
import { createServer } from "node:http";
import { buffer } from "node:stream/consumers";
import { respond } from "./server.mjs";

const policy =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

export async function recordServer(directory, name, bytes, limit, sink) {
  const root = await realpath(directory);
  const path = `/frame/${randomUUID()}`;
  let busy = false,
    received = 0;
  const server = createServer({ headersTimeout: 5000, requestTimeout: 15000 }, async (req, res) => {
    const deny = () => res.writeHead(403).end();
    const headers = req.headers;
    if (headers.host !== host || (headers.origin && headers.origin !== origin)) return deny();
    if (req.url.startsWith(`/${name}/`)) {
      res.setHeader("Content-Security-Policy", policy);
      return respond(root, req, res).catch(() => res.writeHead(404).end());
    }
    if (
      req.method !== "POST" ||
      req.url !== path ||
      headers.origin !== origin ||
      headers["content-length"] !== String(bytes) ||
      headers["content-encoding"] ||
      busy ||
      received >= limit
    )
      return deny();
    busy = true;
    try {
      const frame = await buffer(req);
      if (frame.length !== bytes) return deny();
      await new Promise((resolve, reject) =>
        sink.write(frame, (error) => (error ? reject(error) : resolve())),
      );
      received++;
      res.writeHead(204).end();
    } catch {
      res.writeHead(500).end();
    } finally {
      busy = false;
    }
  });
  server.setTimeout(15000);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const host = `127.0.0.1:${server.address().port}`;
  const origin = `http://${host}`;
  return {
    origin,
    path,
    async close() {
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
    },
  };
}
