import { Memory } from "@crystal/resources";
import { check } from "../check.ts";
import { playback } from "./animation.ts";
import {
  type Document,
  entry,
  list,
  object,
  readDocument,
  type Source,
  Storage,
} from "./document.ts";
import { materialCache, textures } from "./material.ts";
import { type Tree, tree } from "./nodes.ts";
import { meshCache } from "./primitive.ts";
import { type Rig, rigsOf } from "./skin.ts";

export type { Source } from "./document.ts";
export type { EmbeddedImage } from "./images.ts";

export interface ParseOptions {
  scene?: number;
  memory?: Memory;
}

function primitives(
  doc: Document,
  graph: Tree,
  rigs: Map<number, Rig>,
  scratch: Storage,
  retained: Storage,
) {
  const items = [];
  const geometry = meshCache(doc, scratch, retained);
  const material = materialCache(doc, scratch);
  let instances = 0;
  for (const [id, groups] of graph.instances)
    for (const [skin, nodes] of groups) {
      const source = entry(doc.root.meshes, id, "mesh");
      const parts = list(source.primitives, "primitives");
      check(parts.length > 0 && parts.length + items.length <= 4096, "invalid primitive count");
      instances += parts.length * nodes.length;
      check(instances <= 65536, "instance limit exceeded");
      for (const raw of parts) {
        const p = object(raw, "primitive");
        const properties = material(p.material);
        if (textures(properties).some(Boolean))
          check(
            object(p.attributes, "attributes").TEXCOORD_0 !== undefined,
            "texture needs TEXCOORD_0",
          );
        items.push({ ...geometry(p, rigs.get(skin)), material: properties, nodes });
      }
    }
  check(items.length, "selected scene has no meshes");
  return items;
}

export function prepare(
  input: Source,
  { scene, memory = new Memory() }: ParseOptions = {},
  retainSkins = false,
) {
  const doc = readDocument(input, memory);
  const scratch = new Storage(memory),
    live = new Storage(memory);
  try {
    const graph = tree(doc, scene, live);
    const rigs = rigsOf(doc, graph, scratch, live);
    const motion = playback(doc, graph, live, [...rigs.values()]);
    const items = primitives(doc, graph, rigs, scratch, retainSkins ? live : scratch);
    return {
      motion,
      primitives: items,
      release() {
        scratch.release();
        items.length = 0;
      },
    };
  } catch (error) {
    scratch.release();
    live.release();
    throw error;
  } finally {
    doc.staging.release();
  }
}

export function parseGLB(input: Source, options?: ParseOptions) {
  const { motion, primitives, release } = prepare(input, options);
  return {
    ...motion,
    primitives,
    destroy() {
      release();
      motion.destroy();
    },
  };
}

export type ParsedGLB = ReturnType<typeof parseGLB>;
