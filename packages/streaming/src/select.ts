import type { Batch, Vec3 } from "@crystal/renderer";
import type { Cluster, View } from "./types.ts";

export interface Resident {
  page: Cluster;
  batch: Batch;
  children: readonly Cluster[];
}

function distance({ min, max }: Cluster, position: Vec3) {
  let squared = 0;
  for (let i = 0; i < 3; i++) {
    const gap = Math.max(min[i] - position[i], position[i] - max[i], 0);
    squared += gap * gap;
  }
  return Math.max(Math.sqrt(squared), 1e-6);
}

export function validate(page: Cluster) {
  if (
    !page.id ||
    !Number.isSafeInteger(page.bytes) ||
    page.bytes < 1 ||
    !Number.isSafeInteger(page.depth) ||
    page.depth < 0
  )
    throw Error("Invalid geometry page");
  if (
    ![...page.min, ...page.max, page.error].every(Number.isFinite) ||
    page.error < 0 ||
    page.min.some((low, i) => low > page.max[i])
  )
    throw Error(`Invalid bounds or error for page ${page.id}`);
}

function priorities({ position, height, fovY, errorPixels = 3 }: View) {
  if (
    ![...position, height, fovY, errorPixels].every(Number.isFinite) ||
    height <= 0 ||
    fovY <= 0 ||
    fovY >= Math.PI ||
    errorPixels <= 0
  )
    throw RangeError("Invalid perspective view");
  const scale = height / (2 * Math.tan(fovY / 2));
  const queue: { item: Resident; pixels: number }[] = [];
  function add(item: Resident) {
    if (!item.children.length) return;
    const pixels = (item.page.error * scale) / distance(item.page, position);
    if (pixels <= errorPixels) return;
    let at = queue.length;
    while (at && queue[at - 1].pixels >= pixels) at--;
    queue.splice(at, 0, { item, pixels });
  }
  return { add, next: () => queue.pop()?.item };
}

export function select(
  root: Resident,
  resident: ReadonlyMap<string, Resident>,
  view: View,
  maxBytes: number,
) {
  const needed = new Map([[root.page.id, root.page]]);
  const draw = new Set([root]);
  const priority = priorities(view);
  priority.add(root);
  let reserved = root.page.bytes;
  let budgetLimited = 0;
  for (let parent = priority.next(); parent; parent = priority.next()) {
    const children = parent.children;
    const groupSize = children.reduce((total, child) => total + child.bytes, 0);
    if (reserved + groupSize > maxBytes) {
      budgetLimited++;
      continue;
    }
    reserved += groupSize;
    const loaded = [];
    for (const child of children) {
      if (needed.has(child.id)) throw Error(`Duplicate page id ${child.id}`);
      needed.set(child.id, child);
      const entry = resident.get(child.id);
      if (entry) loaded.push(entry);
    }
    if (loaded.length !== children.length) continue;
    draw.delete(parent);
    for (const child of loaded) {
      draw.add(child);
      priority.add(child);
    }
  }
  return { needed, draw, reserved, budgetLimited };
}
