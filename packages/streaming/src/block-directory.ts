import { directory } from "./archive.ts";
import { type Block, bounded, layout, limits } from "./block-codec.ts";
import { validateDigest } from "./block-io.ts";
import type { MeshManifest } from "./format.ts";

interface RawPart {
  manifest: MeshManifest;
  blocks: Block[];
}

export interface Chunk extends Block {
  manifest: MeshManifest;
  decoded: number;
}

export interface Location {
  chunk: Chunk;
  start: number;
}

// Only reuse a content hash when the same sequence of vertex/index streams is requested.
function sameLayout(a: Chunk, b: Chunk) {
  return (
    a.bytes === b.bytes &&
    a.unpacked === b.unpacked &&
    a.pages.length === b.pages.length &&
    a.manifest.tangents === b.manifest.tangents &&
    a.manifest.vertexAlpha === b.manifest.vertexAlpha &&
    a.pages.every((id, i) => {
      const x = a.manifest.pages[id],
        y = b.manifest.pages[b.pages[i]];
      return x.vertices === y.vertices && x.triangles === y.triangles;
    })
  );
}

function register(manifest: MeshManifest, block: Block, chunks: Map<string, Chunk>) {
  validateDigest(block, limits.packed);
  const { sha256, bytes, pages, unpacked } = block;
  const { vertices, indices, stride, decoded } = layout(manifest, pages);
  bounded(unpacked, limits.packed);
  const words = (unpacked - 4) / 4 - vertices - indices;
  bounded(words / stride, vertices);
  const chunk = { sha256, bytes, pages, unpacked, decoded, manifest };
  const previous = chunks.get(sha256);
  if (previous && !sameLayout(previous, chunk))
    throw RangeError("Conflicting geometry block layout");
  chunks.set(sha256, chunk);
  return chunk;
}

function indexPart(part: RawPart, chunks: Map<string, Chunk>) {
  const { table, tangents, vertexAlpha } = directory(part.manifest);
  for (const page of table) {
    Object.freeze(page.children);
    Object.freeze(page);
  }
  const manifest = Object.freeze({
    version: 1 as const,
    pages: Object.freeze(table),
    tangents,
    vertexAlpha,
  });
  const locations: Location[] = [];
  if (!Array.isArray(part.blocks) || !part.blocks.length)
    throw RangeError("Missing geometry blocks");
  let covered = 0;
  for (const [i, block] of part.blocks.entries()) {
    if (
      !Array.isArray(block.pages) ||
      !block.pages.length ||
      (i === 0 && (block.pages.length !== 1 || block.pages[0] !== 0))
    )
      throw RangeError("Expected a standalone geometry root");
    for (const id of block.pages)
      if (!Number.isSafeInteger(id) || !table[id]) throw RangeError("Unknown geometry block page");
    const chunk = register(manifest, block, chunks);
    let start = 0;
    for (const id of chunk.pages) {
      if (locations[id]) throw RangeError("Repeated geometry block page");
      locations[id] = { chunk, start };
      start += table[id].bytes;
      covered++;
    }
  }
  if (covered !== table.length) throw RangeError("Missing geometry block page");
  return { manifest, locations };
}

export function parseDirectory(bytes: Uint8Array) {
  const wire: { version: number; parts: RawPart[] } = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(bytes),
  );
  if (wire?.version !== 1 || !Array.isArray(wire.parts))
    throw RangeError("Invalid geometry block directory");
  bounded(wire.parts.length, limits.parts);
  const chunks = new Map<string, Chunk>();
  return wire.parts.map((part) => indexPart(part, chunks));
}
