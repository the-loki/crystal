import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { withBrowser } from "./browser.mjs";
import { compileSource } from "./pack-geometry.mjs";
import { serve } from "./server.mjs";

const hash = (bytes) => createHash("sha256").update(bytes).digest("base64");

async function stage(dir, temp) {
  for (const file of await readdir(dir, { withFileTypes: true })) {
    if (file.isFile() && /^(index|[\w-]{43})\.cgb$/.test(file.name))
      await copyFile(join(dir, file.name), join(temp, file.name));
  }
  await writeFile(join(temp, "index.html"), "<!doctype html><title>Geometry verification</title>");
  await build({
    stdin: {
      resolveDir: import.meta.dirname,
      contents: `
    export {openBlocks} from "../packages/content/streaming/src/archive/blocks.ts";
    export {Memory} from "../packages/runtime/resources/src/index.ts";
  `,
    },
    bundle: true,
    format: "esm",
    conditions: ["crystal"],
    outfile: join(temp, "verify.js"),
  });
}

async function verifyPages(ref) {
  const { openBlocks, Memory } = await import("./verify.js");
  const memory = new Memory(),
    signal = new AbortController().signal;
  const started = performance.now();
  const pack = await openBlocks({ ...ref, url: new URL("index.cgb", location.href) }, { memory });
  const reports = pack.parts.map(({ manifest }) => ({ manifest, hashes: [] }));
  async function read(i, id) {
    const { manifest, read } = pack.parts[i];
    const data = await read(manifest.pages[id], signal);
    const digest = await crypto.subtle.digest("SHA-256", data);
    reports[i].hashes[id] = btoa(String.fromCharCode(...new Uint8Array(digest)));
  }
  async function chunks(ids, consume) {
    for (let at = 0; at < ids.length; at += 64)
      await Promise.all(ids.slice(at, at + 64).map(consume));
  }
  try {
    await chunks(
      reports.map((_, i) => i),
      (i) => read(i, 0),
    );
    const firstBytes = pack.stats().downloaded,
      firstMs = performance.now() - started;
    for (const [i, { manifest }] of reports.entries()) {
      const ids = manifest.pages.flatMap((page) => page.children);
      await chunks(ids, (id) => read(i, id));
    }
    await pack.idle();
    const stats = pack.stats();
    pack.destroy();
    return {
      reports,
      firstBytes,
      firstMs,
      totalMs: performance.now() - started,
      stats,
      ram: memory.status().ram,
    };
  } finally {
    pack.destroy();
  }
}

async function verify(root, ref) {
  const host = await serve(root, 0);
  try {
    return await withBrowser(async (context) => {
      const page = await context.newPage();
      await page.goto(`${host.url}/`);
      return page.evaluate(verifyPages, ref);
    });
  } finally {
    await host.close();
  }
}

const [source, dir, leaf, ...args] = process.argv.slice(2);
const weld = args.length === 1 || args.length === 3 ? Number(args.pop()) : 0;
const [sha256, bytes, ...extra] = args;
if (
  !source ||
  !dir ||
  !leaf ||
  !!sha256 !== !!bytes ||
  extra.length ||
  !Number.isFinite(weld) ||
  weld < 0 ||
  weld > 5
)
  throw Error(
    "Expected <source.glb.gz> <out-dir> <leafTriangles> [<base64-sha256> <bytes>] [weldNormalDegrees]",
  );
const temp = await mkdtemp(join(tmpdir(), "crystal-verify-blocks-"));
try {
  await stage(dir, temp);
  const index = await readFile(join(temp, "index.cgb"));
  const ref = { sha256: sha256 ?? hash(index), bytes: bytes ? Number(bytes) : index.length };
  const { reports, ram, ...measurements } = await verify(temp, ref);
  assert.equal(ram.used, 0);
  let parts = 0,
    pages = 0;
  for await (const compiled of compileSource(source, Number(leaf), weld)) {
    const report = reports[parts];
    assert.deepEqual(
      report?.manifest,
      compiled.manifest,
      `Geometry manifest mismatch for primitive ${parts}`,
    );
    for (const [id, page] of compiled.pages.entries()) {
      assert.equal(report.hashes[id], hash(page), `Byte mismatch in primitive ${parts} page ${id}`);
      pages++;
    }
    parts++;
  }
  assert.equal(reports.length, parts);
  console.log(JSON.stringify({ ...ref, parts, pages, peakRam: ram.peak, ...measurements }));
} finally {
  await rm(temp, { recursive: true, force: true });
}
