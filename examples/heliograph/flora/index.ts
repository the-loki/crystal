import { plane } from "@crystal/geometry";
import type { Batch, Instance, Renderer, Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { ShadowBatch } from "../casters.ts";
import type { AllowsPlant, HeightAt } from "./habitat.ts";
import { model } from "./model.ts";
import { shadowWindow } from "./shadow.ts";
import { bend, classify, type Root, shade, species, stream, varied } from "./stream.ts";

export { floraSurfaceWGSL } from "./finish.ts";

type Draw = Batch & { instances: Instance[]; cost: number; animated: Root[] };
function controls() {
  return {
    tiles: 0,
    plants: 0,
    trees: 0,
    visible: 0,
    shadows: 0,
    batches: 0,
    triangles: 0,
    meshBytes: 0,
    ram: 0,
    blocked: 0,
    wind: 0,
  };
}

type Port = Pick<Renderer, "createMesh" | "createMaterial">;
function upload(scope: ResourceScope, renderer: Port) {
  const batches: Draw[] = [];
  const groups = new Map<string, Draw[]>();
  const shadows = new Map<string, ShadowBatch>();
  let meshBytes = 0;
  for (const [i, kind] of species.entries()) {
    const pbr = scope.own(renderer.createMaterial({ variant: 1900 + i }));
    for (const other of varied(kind) ? [false, true] : [false]) {
      const style = other ? `${kind}2` : kind;
      const group: Draw[] = [];
      for (const level of [0, 1, 2, 3] as const) {
        const data = model(kind, level, other);
        meshBytes += data.vertices.byteLength + data.indices.byteLength;
        const mesh = scope.own(renderer.createMesh(data));
        group.push({
          mesh,
          pbr,
          instances: [],
          animated: [],
          castShadow: false,
          surface: "custom",
          cost: data.indices.length / 3,
          revision: 0,
        });
      }
      if (kind === "brush" || kind === "palm" || kind === "acacia" || kind === "juniper") {
        const proxy = group[2];
        const shade: Draw & ShadowBatch = {
          mesh: proxy.mesh,
          instances: [],
          animated: [],
          castShadow: true,
          shadowOnly: true,
          cost: proxy.cost,
          revision: 0,
        };
        shadows.set(style, shade);
        batches.push(shade);
      }
      groups.set(style, group);
      batches.push(group[3], group[2], group[1], group[0]);
    }
  }
  const base = plane(2, 2);
  meshBytes += base.vertices.byteLength + base.indices.byteLength;
  const contact: Draw = {
    mesh: scope.own(renderer.createMesh(base)),
    pbr: scope.own(renderer.createMaterial({ variant: 1910 })),
    surface: "custom",
    instances: [],
    animated: [],
    cost: 2,
    transparent: true,
    castShadow: false,
    revision: 0,
  };
  batches.push(contact);
  return { batches, groups, shadows, meshBytes, contact };
}
function occupied(memory: Memory) {
  const { used, idle } = memory.status().ram;
  return used - idle;
}

export function createFlora(
  renderer: Port,
  heightAt: HeightAt,
  allowsPlant: AllowsPlant,
  memory?: Memory,
) {
  return ResourceScope.build((scope) => {
    const { batches, groups, shadows, meshBytes, contact } = upload(scope, renderer);
    const visible: Batch[] = [];
    const state = controls(),
      world = stream(heightAt, allowsPlant, memory);
    state.meshBytes = meshBytes;
    let closed = false;
    scope.defer(() => {
      closed = true;
      world.destroy();
      groups.clear();
      shadows.clear();
      contact.instances.length = 0;
      visible.length = batches.length = 0;
      Object.assign(state, controls());
    });
    const last = [Infinity, Infinity, Infinity];
    let clock = Infinity,
      pressure = 0;
    const casters = shadowWindow(world.cells, shadows);
    function assemble(eye: Vec3) {
      world.update(eye);
      state.tiles = world.cells.size;
      state.ram = world.stats.ram;
      state.shadows = casters(eye, state.blocked > 0);
      state.blocked = world.stats.blocked;
      if (state.blocked && memory) pressure = occupied(memory);
      for (const b of batches) {
        if (b.shadowOnly) continue;
        b.instances.length = b.animated.length = 0;
        b.revision = (b.revision ?? 0) + 1;
      }
      state.plants = state.trees = state.visible = state.triangles = state.wind = 0;
      for (const cell of world.cells.values())
        for (const plant of cell.roots) {
          state.plants++;
          if (!classify(plant, eye)) continue;
          const { stock, draw, row, amplitude } = plant;
          const group = groups.get(plant.style);
          if (!group) continue;
          const batch = group[row];
          batch.instances.push(draw);
          if (amplitude > 0) {
            batch.animated.push(plant);
            state.wind++;
          }
          const tree = stock.size > 3.5;
          if (tree) state.trees++;
          const dx = stock.x - eye[0],
            dy = stock.y - eye[1],
            dz = stock.z - eye[2];
          if (dx * dx + dy * dy + dz * dz < 67 * 67) {
            contact.instances.push(shade(plant, heightAt));
            state.triangles += 2;
          }
          state.visible++;
          state.triangles += batch.cost;
        }
      visible.length = 0;
      for (const batch of batches) if (batch.instances.length) visible.push(batch);
      state.batches = visible.length;
      last[0] = eye[0];
      last[1] = eye[1];
      last[2] = eye[2];
    }
    function update(eye: Vec3, time: number) {
      if (closed) throw Error("Flora closed");
      if (!eye.every(Number.isFinite) || !Number.isFinite(time))
        throw RangeError("Invalid flora camera or time");
      const retry = state.blocked > 0 && memory && occupied(memory) < pressure;
      const changed =
        retry || Math.hypot(last[0] - eye[0], last[1] - eye[1], last[2] - eye[2]) >= 1.51;
      if (changed) assemble(eye);
      if (changed || clock !== time) {
        for (const batch of batches) {
          if (!batch.animated.length) continue;
          batch.revision = (batch.revision ?? 0) + 1;
          for (const item of batch.animated) bend(item, time);
        }
        clock = time;
      }
      return visible;
    }
    return { update, inspect: () => ({ ...state }) };
  });
}
