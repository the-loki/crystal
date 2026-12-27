import type { Optional } from "@crystal/core";
import { check } from "../check.ts";
import { accessor } from "./accessor.ts";
import { type Document, entry, index, list, type RecordData, type Storage } from "./document.ts";
import type { Tree } from "./nodes.ts";

export interface Rig {
  name: string;
  index: number;
  joints: Uint32Array;
  inverseBindMatrices: Float32Array;
  palette: Float32Array<ArrayBuffer>;
  revision: number;
}

export interface SkinData {
  rig: Rig;
  joints: Uint16Array;
  weights: Float32Array;
}

// A contiguous subtree interval keeps ancestor checks linear even for deeply nested rigs.
function ancestry({ order, nodes }: Tree, scratch: Storage) {
  scratch.allocate("joint hierarchy", order.length * 12);
  const start = new Uint32Array(order.length),
    size = new Uint32Array(order.length).fill(1),
    root = new Uint32Array(order.length);
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i],
      parent = nodes[id].parent;
    if (parent >= 0) size[parent] += size[id];
  }
  for (const id of order) {
    const { parent, children } = nodes[id];
    root[id] = parent < 0 ? id : root[parent];
    let cursor = start[id] + 1;
    for (const item of children) {
      const child = Number(item);
      start[child] = cursor;
      cursor += size[child];
    }
  }
  const contains = (ancestor: number, child: number) =>
    root[child] === root[ancestor] &&
    start[child] >= start[ancestor] &&
    start[child] < start[ancestor] + size[ancestor];
  return { contains, root };
}

function inverse(doc: Document, source: RecordData, count: number) {
  const ref = source.inverseBindMatrices;
  const data = ref === undefined ? undefined : accessor(doc, ref, "inverseBindMatrices");
  check(!data || data.count >= count, "missing inverse bind matrices");
  const out = new Float32Array(count * 16);
  for (let i = 0; i < count; i++) {
    const at = i * 16;
    for (let j = 0; j < 16; j++) out[at + j] = data ? data.get(i, j) : Number(j % 5 === 0);
    check(
      !out[at + 3] && !out[at + 7] && !out[at + 11] && out[at + 15] === 1,
      "non-affine inverse bind matrix",
    );
  }
  return out;
}

export function rigsOf(doc: Document, tree: Tree, scratch: Storage, live: Storage) {
  const rigs = new Map<number, Rig>();
  let ancestor: Optional<ReturnType<typeof ancestry>>;
  for (const groups of tree.instances.values())
    for (const id of groups.keys()) {
      if (id < 0 || rigs.has(id)) continue;
      ancestor ??= ancestry(tree, scratch);
      const skin = entry(doc.root.skins, id, "skin"),
        refs = list(skin.joints, "joints");
      check(refs.length > 0 && new Set(refs).size === refs.length, "expected unique skin joints");
      live.allocate("skin palette", refs.length * (4 + 64 * 2));
      const joints = Uint32Array.from(refs, (item) => index(item, tree.nodes, "joint"));
      const root =
        skin.skeleton !== undefined
          ? index(skin.skeleton, tree.nodes, "skeleton")
          : ancestor.root[joints[0]];
      check(tree.selected.has(root), "skeleton outside selected scene");
      for (const joint of joints)
        check(ancestor.contains(root, joint), "joints do not share a root");
      const name = typeof skin.name === "string" ? skin.name : "";
      const palette = new Float32Array(joints.length * 16);
      rigs.set(id, {
        index: id,
        name,
        joints,
        palette,
        inverseBindMatrices: inverse(doc, skin, joints.length),
        revision: 0,
      });
    }
  return rigs;
}

export function updatePalette(rig: Rig, world: Float32Array[]) {
  const { joints, inverseBindMatrices: bind, palette } = rig;
  let changed = false;
  for (let joint = 0; joint < joints.length; joint++) {
    const m = world[joints[joint]];
    for (let c = 0; c < 16; c += 4) {
      const k = joint * 16 + c;
      for (let r = 0; r < 4; r++) {
        const value = Math.fround(
          m[r] * bind[k] +
            m[r + 4] * bind[k + 1] +
            m[r + 8] * bind[k + 2] +
            m[r + 12] * bind[k + 3],
        );
        check(Number.isFinite(value), "non-finite joint palette");
        if (value !== palette[k + r]) changed = true;
        palette[k + r] = value;
      }
    }
  }
  if (changed) rig.revision++;
}

export function influences(
  doc: Document,
  a: RecordData,
  count: number,
  vertices: number,
  rig: Rig,
  storage: Storage,
) {
  const ids = accessor(doc, a.JOINTS_0, "JOINTS_0"),
    values = accessor(doc, a.WEIGHTS_0, "WEIGHTS_0");
  check(ids.count === count && values.count === count, "joint attribute counts differ");
  storage.allocate("joint influences", vertices * 24);
  const joints = new Uint16Array(vertices * 4),
    weights = new Float32Array(vertices * 4);
  function copy(src: number, dst: number) {
    const offset = dst * 4;
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const id = ids.get(src, j),
        weight = values.get(src, j);
      check(id < rig.joints.length, "joint outside skin");
      check(weight >= 0 && weight <= 1, "invalid joint weight");
      joints[offset + j] = id;
      weights[offset + j] = weight;
      total += weight;
    }
    check(total > 0, "zero joint weights");
    for (let j = 0; j < 4; j++) weights[offset + j] /= total;
  }
  return { data: { joints, weights, rig }, copy };
}
