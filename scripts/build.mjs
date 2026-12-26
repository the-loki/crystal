import { execFileSync } from "node:child_process";
import { cp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export async function publishOutput(root) {
  const build = join(root, ".build");
  for (const name of await readdir(build)) {
    const target = join(root, "packages", name, "dist");
    await rm(target, { recursive: true, force: true });
    await cp(join(build, name, "src"), target, { recursive: true });
  }
}

if (import.meta.main) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  await rm(join(root, ".build"), { recursive: true, force: true });
  const compiler = fileURLToPath(import.meta.resolve("typescript/bin/tsc"));
  execFileSync(process.execPath, [compiler, "-p", "tsconfig.build.json"], {
    cwd: root,
    stdio: "inherit",
  });
  await publishOutput(root);
}
