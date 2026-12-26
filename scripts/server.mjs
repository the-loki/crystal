import { readFile, realpath } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, sep } from "node:path";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json",
  ".woff2": "font/woff2",
};

export async function respond(root, req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405).end();
  const href = new URL(req.url, "http://127.0.0.1");
  const path = decodeURIComponent(href.pathname);
  const file = await realpath(join(root, path, path.endsWith("/") ? "index.html" : ""));
  if (!file.startsWith(root + sep)) return res.writeHead(404).end();
  const data = await readFile(file);
  res.writeHead(200, {
    "Content-Type": types[extname(file)] ?? "application/octet-stream",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  });
  res.end(data);
}

export async function serve(directory, port = 4173) {
  const root = await realpath(directory);
  const server = createServer((req, res) => {
    respond(root, req, res).catch(() => res.writeHead(404).end());
  });
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(port, "127.0.0.1", resolve),
  );
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}

if (import.meta.main) {
  const host = await serve("dist", Number(process.env.PORT ?? 4173));
  console.log(`Crystal  ${host.url}/`);
}
