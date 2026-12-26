import { agave, brush, tussock } from "./ground.ts";
import type { Kind } from "./habitat.ts";
import { palm } from "./palm.ts";
import { type Level, Shape } from "./shape.ts";
import { tree } from "./tree.ts";

export function model(kind: Kind, level: Level, variation = false) {
  const f = new Shape();
  switch (kind) {
    case "palm":
      palm(f, level, variation);
      break;
    case "juniper":
    case "acacia":
      tree(f, level, kind === "juniper", variation);
      break;
    case "grass":
    case "reed":
      tussock(f, level, kind === "reed");
      break;
    case "agave":
      agave(f, level, variation);
      break;
    case "brush":
      brush(f, level);
      break;
  }
  return f.finish();
}
