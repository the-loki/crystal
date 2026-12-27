import type { Optional } from "@crystal/core";
import { ParticlePool } from "@crystal/effects";
import { merge, plane, surface, transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Mesh, Renderer } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";

export type Port = Pick<Renderer, "createMesh" | "createMaterial">;
export type Layer = ReturnType<typeof layer>;

function layer(
  scope: ResourceScope,
  renderer: Port,
  mesh: Mesh,
  variant: number,
  capacity: number,
  memory: Optional<Memory>,
) {
  const pbr = scope.own(renderer.createMaterial({ variant }));
  const allocation = memory?.reserve("Speed effect transforms", { ram: capacity * 64 });
  if (allocation) scope.defer(() => allocation.release());
  const storage: Instance[] = [];
  const instances: Instance[] = [];
  const batch: Batch = {
    mesh,
    pbr,
    instances,
    surface: "custom",
    // Shards and paper overlap. Their depth must win independently of GPU compaction order.
    transparent: variant !== 36 && variant !== 37,
    castShadow: false,
    revision: 0,
  };
  scope.defer(() => {
    storage.length = instances.length = 0;
  });
  function draw(tint: Vec3, parameter: number) {
    const i = instances.length;
    if (i >= capacity) throw Error("Speed effect instance capacity exceeded");
    storage[i] ??= { model: transform() };
    const item = storage[i];
    item.tint = tint;
    item.parameter = parameter;
    instances.push(item);
    return item.model;
  }
  function finish(batches: Batch[]) {
    if (!instances.length) return;
    batch.revision = (batch.revision ?? 0) + 1;
    batches.push(batch);
  }
  return {
    draw,
    finish,
    count: () => instances.length,
    clear() {
      instances.length = 0;
    },
  };
}

function flame() {
  const plume = surface(24, 32, (u, v) => {
    const a = u * Math.PI * 2;
    const grow = Math.sin(Math.PI * v);
    const cloud = 0.021 * Math.sin(3 * a + v * 8) + 0.009 * Math.sin(7 * a - v * 9);
    const r = (0.068 + (0.045 + cloud) * grow) * (1 - v ** 2.58) + 0.0015;
    return [Math.sin(a) * r + 0.019 * v * v, Math.cos(a) * r * 0.786 + 0.036 * v * v, -v];
  });
  const core = surface(20, 35, (u, v) => {
    const a = u * Math.PI * 2;
    const shock = Math.sin(v * (22 + v * 7)) * 0.013 * (1 - v);
    const r = (0.051 + shock) * (1 - v ** 1.83) + 0.001;
    return [Math.sin(a) * r, Math.cos(a) * r * 0.786 + 0.012 * v * v, -v * 0.689];
  });
  for (let i = 6; i < core.vertices.length; i += 12) core.vertices[i] += 2;
  return merge([{ mesh: core }, { mesh: plume }]);
}

// Two arc ends fade before the road. The open center leaves the driving line untouched.
function chargeArc() {
  const arc = surface(56, 1, (u, v) => {
    const a = -1.074 + u * (Math.PI + 2.148);
    const r = 0.332 + 0.158 * v;
    return [r * Math.cos(a), 0, -r * Math.sin(a)];
  });
  const { vertices } = arc;
  for (let i = 0; i < vertices.length; i += 12) {
    vertices[i + 6] = 0.5 + vertices[i];
    vertices[i + 7] = 0.5 - vertices[i + 2];
  }
  return arc;
}

export function layers(renderer: Port, memory?: Memory) {
  return ResourceScope.build((scope) => {
    const tile = scope.own(renderer.createMesh(plane()));
    const nozzle = scope.own(renderer.createMesh(flame()));
    const items: Layer[] = [];
    const add = (variant: number, capacity: number, mesh = tile) => {
      const item = layer(scope, renderer, mesh, variant, capacity, memory);
      items.push(item);
      return item;
    };
    const pools: ParticlePool[] = [];
    function stream(variant: number, capacity: number, mesh = tile) {
      const pool = scope.own(new ParticlePool(capacity, variant, memory));
      pools.push(pool);
      return { ...add(variant, capacity, mesh), pool };
    }
    const marks = stream(31, 784);
    const glow = add(32, 10);
    const smoke = stream(33, 176);
    const flames = add(30, 10, nozzle);
    const embers = stream(34, 192);
    const sparks = stream(35, 248);
    const shards = stream(36, 144);
    const paper = stream(37, 536);
    const waves = stream(38, 2, scope.own(renderer.createMesh(chargeArc())));
    return { items, pools, marks, glow, smoke, flames, embers, sparks, shards, paper, waves };
  });
}
export type Layers = ReturnType<typeof layers>;

// A unit XZ quad becomes a streak along the flight direction with its width facing the camera.
export function streaks(layer: Layers["embers"], eye: Vec3, dt: number) {
  layer.pool.each((p) => {
    const { x, y, z, vx, vy, vz } = p;
    const f = p.age / p.life;
    const width = p.startSize * (1 - f) + p.endSize * f;
    const m = layer.draw(p.color, p.opacity * (1 - f * f));
    const rx = x - eye[0],
      ry = y - eye[1],
      rz = z - eye[2];
    const a = vy * rz - vz * ry,
      b = vz * rx - vx * rz,
      c = vx * ry - vy * rx;
    const scale = width / (Math.hypot(a, b, c) || 1);
    const speed = Math.hypot(vx, vy, vz) || 1;
    const e = Math.max((1.7 * width) / speed, dt * (1 - f * 0.51));
    m[0] = scale * a;
    m[1] = scale * b;
    m[2] = scale * c;
    m[4] = ((b * vz - c * vy) * scale) / speed;
    m[5] = ((c * vx - a * vz) * scale) / speed;
    m[6] = ((a * vy - b * vx) * scale) / speed;
    m[8] = vx * e;
    m[9] = vy * e;
    m[10] = vz * e;
    m[12] = x - vx * e * 0.32;
    m[13] = y - vy * e * 0.32;
    m[14] = z - vz * e * 0.32;
  });
}
