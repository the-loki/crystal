import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";

test("Local guide links and example captures resolve in a source checkout", () => {
  const docs = globSync(["README.md", "GLOSSARY.md", "docs/**/*.md", "examples/*/README.md"]);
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
