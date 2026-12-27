import { globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

export function workspacePackages(root = ".") {
  return globSync("packages/*/*/package.json", { cwd: root })
    .sort()
    .map((file) => {
      const path = join(root, file);
      return { dir: dirname(path), manifest: JSON.parse(readFileSync(path, "utf8")) };
    });
}
