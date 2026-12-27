import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { test } from "node:test";
import { workspacePackages } from "./workspace.mjs";

test("The package guide points to every workspace library", () => {
  const guide = readFileSync("packages/README.md", "utf8");
  for (const { dir } of workspacePackages()) {
    const path = relative("packages", dir).replaceAll("\\", "/");
    assert.ok(guide.includes(`](${path}/)`), path);
  }
});

test("Local guide links and example captures resolve in a source checkout", () => {
  const docs = globSync([
    "README.md",
    "GLOSSARY.md",
    "packages/README.md",
    "docs/**/*.md",
    "examples/*/README.md",
  ]);
  const missing = [];
  for (const file of docs) {
    const body = readFileSync(file, "utf8").replace(/^```[\s\S]*?^```/gm, "");
    for (const [, link] of body.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:|^#/i.test(link)) continue;
      const path = decodeURIComponent(link.split(/[?#]/)[0]);
      if (!existsSync(resolve(dirname(file), path))) missing.push({ file, path });
    }
  }
  assert.deepEqual(missing, []);
});

test("The quickstart lookup finds a public API in the local checkout", () => {
  const guide = readFileSync("README.md", "utf8");
  const example = guide.match(/`node scripts\/api\.mjs ([\w.]+) --from (@crystal\/[\w/-]+)`/);
  assert.ok(example);
  const [, name, entry] = example;
  const page = JSON.parse(
    execFileSync(process.execPath, ["scripts/api.mjs", name, "--from", entry], {
      encoding: "utf8",
    }),
  );
  assert.ok(
    page.items.some(
      (item) => item.name === name && item.from === entry && item.signature.length > 0,
    ),
  );
});

test("Geometry and depth comparisons retain the native 2560 by 1440 capture size", () => {
  const captures = [
    ...globSync("docs/images/heliograph-*.webp").map((p) => p.slice("docs/images/".length, -5)),
    "clusters-shaded",
    "clusters-meshlets",
    "clusters-residency",
    "clusters-pages",
    "saltline-stone",
    "saltline-piers",
    "saltline-local-before",
    "saltline-local-after",
    "veilward-floor",
    "saltline-depth-scene",
    "saltline-gate-before",
    "saltline-gate-after",
    "saltline-islands",
    "veilward-mill",
    "veilward-clock",
    "veilward-court",
    "saltline-grid-old",
    "saltline-grid",
    "saltline-sprint",
    "saltline-stands",
    "saltline-bay-old",
    "saltline-bay",
    "veilward-gate-old",
    "veilward-gate",
    "veilward-guards",
    "veilward-bridge",
    "veilward-warden",
    "veilward-thunder",
    "saltline-movie",
    "saltline-cables",
    "saltline-portico",
    "saltline-marina",
    "saltline-result",
    "veilward-duel",
    "veilward-lanterns",
    "veilward-movie",
    "veilward-wings",
    "veilward-result",
  ];
  for (const name of captures) {
    const webp = readFileSync(`docs/images/${name}.webp`);
    assert.equal(webp.toString("ascii", 8, 12), "WEBP");
    const chunk = webp.toString("ascii", 12, 16);
    assert.ok(["VP8 ", "VP8X", "VP8L"].includes(chunk));
    const size =
      chunk === "VP8X"
        ? [webp.readUIntLE(24, 3) + 1, webp.readUIntLE(27, 3) + 1]
        : chunk === "VP8L"
          ? [(webp.readUInt16LE(21) & 16383) + 1, ((webp.readUInt32LE(21) >>> 14) & 16383) + 1]
          : [webp.readUInt16LE(26) & 16383, webp.readUInt16LE(28) & 16383];
    assert.deepEqual(size, [2560, 1440], name);
  }
});
