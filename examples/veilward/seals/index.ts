import { type MeshData, surface, transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Renderer } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { gates } from "../temple/thresholds.ts";
import { field, height, lock, reach, wing } from "./bronze.ts";
import { count, ease, scatter } from "./gold.ts";

export { sealSurfaceWGSL } from "./surface.ts";

type Factory = Pick<Renderer, "createMesh" | "createMaterial">;
type Row = Batch & { instances: Instance[]; revision: number; triangles: number };

function mechanism(z: number) {
  const arms = [-1, 1].map((side) => ({
    model: transform([0, 0, z], [0, 0, 0], [side, 1, -1]),
    parameter: 0,
  }));
  const key = { model: transform([0, height, z - 0.284]), parameter: 0 };
  const light = { model: transform([0, 0, z]), parameter: 0 };
  const chips = Array.from({ length: count }, () => ({ model: transform() }));
  return { z, arms, key, light, chips };
}

export function createSeals(renderer: Factory, { memory }: { memory?: Memory } = {}) {
  const batches: Row[] = [];
  const stats = { batches: 0, instances: 0, triangles: 0, particles: 0, bytes: 0 };
  const ticket = memory?.reserve("Seal transforms", { ram: (count + 4) * 2 * 64 });
  const doors: ReturnType<typeof mechanism>[] = [];
  let closed = false;
  function part(data: MeshData, variant: number) {
    const pbr = renderer.createMaterial({ variant });
    try {
      const mesh = renderer.createMesh(data);
      stats.bytes += data.vertices.byteLength + data.indices.byteLength;
      const row: Row = {
        mesh,
        pbr,
        transparent: variant !== 850,
        surface: "custom",
        revision: 0,
        castShadow: false,
        instances: [],
        triangles: data.indices.length / 3,
      };
      batches.push(row);
      return row;
    } catch (error) {
      pbr.destroy();
      throw error;
    }
  }
  function destroy() {
    if (closed) return;
    closed = true;
    ticket?.release();
    for (const { mesh, pbr, instances } of batches) {
      mesh.destroy();
      pbr?.destroy();
      instances.length = 0;
    }
    batches.length = doors.length = 0;
    stats.batches = stats.instances = stats.triangles = stats.particles = stats.bytes = 0;
  }
  try {
    const arms = part(wing(), 850),
      hub = part(lock(), 850),
      barrier = part(field(), 851);
    const gold = part(
      surface(1, 1, (u, v) => [u * 2 - 1, v * 2 - 1, 0]),
      852,
    );
    doors.push(mechanism(gates[1][0]), mechanism(gates[2][0]));
    const last = new Float64Array(6).fill(NaN);
    function update(eye: Vec3, time: number, openness: readonly [number, number]) {
      if (closed) throw Error("Seals have been disposed");
      const [a, b] = openness;
      if (
        !Number.isFinite(Math.fround(time)) ||
        !eye.every((v) => Number.isFinite(Math.fround(v))) ||
        !(a >= 0 && a <= 1 && b >= 0 && b <= 1)
      )
        throw RangeError("Expected finite camera and time with opening fractions in [0,1]");
      const moving = (a > 0 && a < 1) || (b > 0 && b < 1);
      if (
        last[0] === a &&
        last[1] === b &&
        (!moving || (last[2] === time && eye.every((v, j) => last[3 + j] === v)))
      )
        return;
      last[0] = a;
      last[1] = b;
      last[2] = time;
      last.set(eye, 3);
      for (const row of batches) {
        row.instances.length = 0;
        row.revision++;
      }
      for (let i = 0; i < 2; i++) {
        const { z, arms: pair, key, light, chips } = doors[i],
          p = openness[i];
        if (p >= 1) continue;
        const advance = ease(0.096, 0.856, p);
        if (advance < 1)
          for (const arm of pair) {
            arm.model[12] = arm.model[0] * reach * advance;
            arm.parameter = p;
            arms.instances.push(arm);
          }
        const scale = 1 - ease(0.16, 0.49, p);
        if (scale > 0) {
          const angle = ease(0.01, 0.52, p) * 1.887;
          const m = key.model;
          m[0] = m[5] = Math.cos(angle) * scale;
          m[1] = Math.sin(angle) * scale;
          m[4] = -m[1];
          m[10] = -scale;
          m[13] = height + ease(0.063, 0.53, p) * 0.81;
          key.parameter = p;
          hub.instances.push(key);
        }
        light.parameter = p;
        barrier.instances.push(light);
        scatter(eye, z, p, time, chips, gold.instances);
      }
      stats.instances = stats.triangles = stats.batches = 0;
      stats.particles = gold.instances.length;
      for (const row of batches)
        if (row.instances.length) {
          stats.batches++;
          stats.instances += row.instances.length;
          stats.triangles += row.instances.length * row.triangles;
        }
    }
    return { batches, stats, update, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}
