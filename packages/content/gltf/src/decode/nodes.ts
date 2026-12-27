import type { Optional } from "@crystal/core";
import { multiply, type Quat, transform, type Vec3 } from "@crystal/math";
import { check } from "../check.ts";
import {
  type Document,
  entry,
  index,
  list,
  numbers,
  object,
  optional,
  type RecordData,
  type Storage,
} from "./document.ts";

export function vector(value: unknown, label: string): Vec3 {
  const [x, y, z] = numbers(value, 3, label);
  return [x, y, z];
}
function quaternion(value: unknown): Quat {
  const [x, y, z, w] = numbers(value, 4, "rotation");
  check(Math.abs(Math.hypot(x, y, z, w) - 1) < 0.001, "invalid rotation");
  return [x, y, z, w];
}

function node(value: unknown, skins: unknown[]) {
  const n = object(value, "node");
  check(n.weights === undefined, "morph weights not supported");
  check(n.skin === undefined || n.mesh !== undefined, "skin requires a mesh");
  const skin = n.skin === undefined ? -1 : index(n.skin, skins, "skin");
  const name = typeof n.name === "string" ? n.name : "";
  const position = vector(optional(n.translation, [0, 0, 0]), "translation");
  const rotation = quaternion(optional(n.rotation, [0, 0, 0, 1]));
  const scale = vector(optional(n.scale, [1, 1, 1]), "scale");
  const children = list(n.children, "children");
  const matrix =
    n.matrix === undefined ? undefined : new Float32Array(numbers(n.matrix, 16, "matrix"));
  if (matrix) {
    check(
      n.translation === undefined && n.scale === undefined && n.rotation === undefined,
      "matrix and TRS conflict",
    );
    check(!matrix[3] && !matrix[7] && !matrix[11] && matrix[15] === 1, "non-affine matrix");
  }
  return {
    name,
    skin,
    mesh: n.mesh,
    children,
    parent: -1,
    matrix,
    translation: position,
    rotation,
    scale,
  };
}

function roots(root: RecordData, requested: Optional<number>, all: number[]) {
  if (root.scenes === undefined && requested === undefined && root.scene === undefined) return all;
  const scene = entry(root.scenes, requested ?? optional(root.scene, 0), "scene");
  return list(scene.nodes, "scene nodes");
}

export function tree({ root }: Document, requested: Optional<number>, live: Storage) {
  const values = list(root.nodes, "nodes");
  check(values.length > 0, "no nodes");
  live.allocate("node transforms", values.length * 192);
  const skins = list(root.skins, "skins");
  const nodes = values.map((value) => node(value, skins));
  for (const [id, n] of nodes.entries())
    for (const ref of n.children) {
      const child = nodes[index(ref, nodes, "child")];
      check(child.parent < 0, "multiple parents");
      child.parent = id;
    }
  const order = nodes.flatMap((node, id) => (node.parent < 0 ? [id] : []));
  const selected = new Set<number>();
  for (const ref of roots(root, requested, order)) {
    const id = index(ref, nodes, "root");
    check(nodes[id].parent < 0 && !selected.has(id), "invalid scene root");
    selected.add(id);
  }
  for (const id of order) {
    const n = nodes[id];
    for (const child of n.children) order.push(index(child, nodes, "child"));
    if (!selected.has(id) && !selected.has(n.parent)) continue;
    selected.add(id);
  }
  check(order.length === nodes.length, "node cycle");
  const instances = new Map<number, Map<number, number[]>>();
  for (const [id, n] of nodes.entries()) {
    if (!selected.has(id) || n.mesh === undefined) continue;
    const mesh = index(n.mesh, list(root.meshes, "meshes"), "mesh");
    const groups = instances.get(mesh) ?? new Map<number, number[]>();
    const group = groups.get(n.skin) ?? [];
    group.push(id);
    groups.set(n.skin, group);
    instances.set(mesh, groups);
  }
  const matrices = nodes.map(() => transform());
  return { nodes, order, instances, matrices, selected };
}

export type Tree = ReturnType<typeof tree>;
export type Pose = Pick<Tree["nodes"][number], "translation" | "rotation" | "scale">;

export function update(tree: Tree, overrides = new Map<number, Pose>()) {
  const { nodes, order, matrices } = tree;
  for (const id of order) {
    const { parent, matrix } = nodes[id];
    const { translation, rotation, scale } = overrides.get(id) ?? nodes[id];
    const local = matrix ?? transform(translation, rotation, scale);
    const m = parent < 0 ? local : multiply(matrices[parent], local);
    check(m.every(Number.isFinite), "non-finite world matrix");
    matrices[id].set(m);
  }
}
