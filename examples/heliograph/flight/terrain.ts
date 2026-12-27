import type { Entity, World } from "@crystal/core";
import { type StaticCollider, staticBody, type Vec3 } from "@crystal/physics";
import type { Memory } from "@crystal/resources";
import { gearClearance } from "../craft/landing.ts";
import { movingHulls, type TrafficRoute } from "./mobile.ts";

export const limit = 16000,
  ceiling = 5800;
export const extents: Vec3 = [5.36, 0.9, 4.1];

export type HeightAt = (x: number, z: number) => number;
export interface Collider {
  readonly center: Vec3;
  readonly size: Vec3;
  readonly yaw?: number;
}
export interface Warp {
  position: Vec3;
  heading: number;
}
export interface FlightOptions {
  heightAt: HeightAt;
  levelAt?: HeightAt;
  colliders: readonly Collider[];
  moving?: readonly TrafficRoute[];
  memory?: Memory;
  spawn?: Vec3;
}

const pitch = 8,
  steps = 16,
  width = steps + 1,
  span = pitch * steps;
const bytes = (width * width + steps * steps) * 3 * 4 + 12 * steps * steps * 4;
const cell = (n: number) => Math.floor(n / span);
const key = (x: number, z: number) => (x + 128) * 512 + z + 128;

// The source height field is bilinear within each eight-metre cell. One
// centre vertex on a saddle bounds the same error as a uniform 4 m grid,
// while preserving the outside edge shared by neighbouring tiles.
function terrain(x: number, z: number, heightAt: HeightAt): StaticCollider {
  const vertices: number[] = [],
    faces: number[] = [];
  for (let v = 0; v <= span; v += pitch)
    for (let u = 0; u <= span; u += pitch) vertices.push(u, Math.max(0, heightAt(x + u, z + v)), v);
  for (let j = 0; j < steps; j++)
    for (let i = 0; i < steps; i++) {
      const a = j * width + i,
        b = a + width,
        c = b + 1,
        d = a + 1;
      const u = (i + 0.5) * pitch,
        v = (j + 0.5) * pitch;
      const y = Math.max(0, heightAt(x + u, z + v));
      const middle = (vertices[b * 3 + 1] + vertices[d * 3 + 1]) * 0.5;
      if (Math.abs(y - middle) < 0.17) faces.push(a, b, d, b, c, d);
      else {
        const m = vertices.length / 3;
        vertices.push(u, y, v);
        faces.push(a, b, m, b, c, m, c, d, m, d, a, m);
      }
    }
  const shape = {
    type: "mesh",
    positions: new Float32Array(vertices),
    indices: new Uint32Array(faces),
  } as const;
  return { position: [x, 0, z], shape, friction: 0.17 };
}

function obstacle({ center, size: [x, y, z], yaw = 0 }: Collider) {
  if (
    !center.every(Number.isFinite) ||
    ![x, y, z].every((n) => Number.isFinite(n) && n > 0) ||
    !Number.isFinite(yaw)
  )
    throw RangeError("Invalid flight collider");
  const halfExtents: Vec3 = [x / 2, y / 2, z / 2];
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  const body: StaticCollider = {
    position: center,
    shape: { type: "box", halfExtents },
    rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
    friction: 0.07,
  };
  const dx = 0.5 * (Math.abs(x * cos) + Math.abs(z * sin)) + 8;
  const dz = 0.5 * (Math.abs(x * sin) + Math.abs(z * cos)) + 8;
  const top = center[1] + y * 0.5;
  function overlaps(px: number, pz: number, reach = 0) {
    const a = px - center[0],
      b = pz - center[2];
    return (
      Math.abs(cos * a - sin * b) <= x * 0.5 + reach &&
      Math.abs(sin * a + cos * b) <= z * 0.5 + reach
    );
  }
  return { body, overlaps, top, bottom: top - y, dx, dz };
}

type Obstacle = ReturnType<typeof obstacle>;
function stations(boxes: readonly Collider[]) {
  const cells = new Map<number, Obstacle[]>();
  for (const box of boxes) {
    const item = obstacle(box);
    const [x, , z] = box.center;
    const left = cell(Math.max(-limit - span, x - item.dx)),
      right = cell(Math.min(limit + span, x + item.dx));
    const north = cell(Math.max(-limit - span, z - item.dz)),
      south = cell(Math.min(limit + span, z + item.dz));
    for (let i = left; i <= right; i++)
      for (let j = north; j <= south; j++) {
        const k = key(i, j);
        let row = cells.get(k);
        if (!row) {
          row = [];
          cells.set(k, row);
        }
        row.push(item);
      }
  }
  return cells;
}

function stream(world: World, heightAt: HeightAt, cells: Map<number, Obstacle[]>) {
  const tiles = new Map<number, Entity>();
  const active = new Map<Obstacle, Entity>();
  let column = Infinity,
    row = Infinity;
  function attach(body: StaticCollider) {
    const id = world.create();
    world.set(id, staticBody, body);
    return id;
  }
  function follow(value: number, last: number) {
    return Math.abs(value - (last + 0.5) * span) <= span * 0.5 + pitch ? last : cell(value);
  }
  function move([px, , pz]: Vec3) {
    const x = follow(px, column),
      z = follow(pz, row);
    if (column === x && row === z) return;
    const slots = new Set<number>();
    const boxes = new Set<Obstacle>();
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++) {
        const k = key(i, j);
        slots.add(k);
        for (const item of cells.get(k) ?? []) boxes.add(item);
      }
    for (const [k, id] of tiles)
      if (!slots.has(k)) {
        world.destroy(id);
        tiles.delete(k);
      }
    for (const [item, id] of active)
      if (!boxes.has(item)) {
        world.destroy(id);
        active.delete(item);
      }
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++) {
        const k = key(i, j);
        if (!tiles.has(k)) tiles.set(k, attach(terrain(i * span, j * span, heightAt)));
      }
    for (const item of boxes) if (!active.has(item)) active.set(item, attach(item.body));
    column = x;
    row = z;
  }
  function clear() {
    for (const id of tiles.values()) world.destroy(id);
    for (const id of active.values()) world.destroy(id);
    tiles.clear();
    active.clear();
  }
  return { move, clear };
}

export function landscape(
  world: World,
  { heightAt, colliders, memory, moving, levelAt = () => 0 }: FlightOptions,
) {
  const cells = stations(colliders);
  const live = stream(world, heightAt, cells);
  const ticket = memory?.reserve("HR-07 local collision tiles", {
    ram:
      bytes * 9 +
      colliders.length * 256 +
      (moving ?? []).reduce((n, item) => n + item.hulls.length * 256, 0),
  });
  const traffic = (() => {
    try {
      return movingHulls(world, moving);
    } catch (error) {
      ticket?.release();
      throw error;
    }
  })();
  function floor([x, y, z]: Vec3) {
    let level = Math.max(0, heightAt(x, z));
    for (const box of cells.get(key(cell(x), cell(z))) ?? [])
      if (box.top > level && box.top < y && box.overlaps(x, z)) level = box.top;
    return level;
  }
  // Sample a buffered corridor. Even thin rotated walls occupy more than one stride.
  function sight([x, y, z]: Vec3, end: Vec3) {
    const dx = end[0] - x,
      dy = end[1] - y,
      dz = end[2] - z;
    const steps = Math.ceil(Math.hypot(dx, dy, dz) / 0.46);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps,
        u = x + dx * t,
        v = y + dy * t,
        w = z + dz * t;
      if (v < 0.52 + Math.max(0, heightAt(u, w))) return (i - 1) / steps;
      if (traffic.intersects(u, v, w, 0.46, 0.46)) return (i - 1) / steps;
      for (const item of cells.get(key(cell(u), cell(w))) ?? []) {
        if (v > item.bottom - 0.46 && v < item.top + 0.46 && item.overlaps(u, w, 0.46))
          return (i - 1) / steps;
      }
    }
    return 1;
  }
  function accepts({ position, heading }: Warp) {
    if (
      !Array.isArray(position) ||
      position.length !== 3 ||
      !position.every(Number.isFinite) ||
      !Number.isFinite(heading)
    )
      return false;
    const [x, y, z] = position;
    if (
      Math.abs(x) > limit ||
      Math.abs(z) > limit ||
      y > ceiling ||
      y < floor(position) + gearClearance - 0.01
    )
      return false;
    if (traffic.intersects(x, y, z, Math.hypot(extents[0], extents[2]), extents[1])) return false;
    const cos = Math.cos(heading),
      sin = Math.sin(heading);
    for (const u of [-extents[0], 0, extents[0]])
      for (const v of [-extents[2], 0, extents[2]]) {
        const roof = heightAt(x + u * cos + v * sin, z + u * sin - v * cos);
        if (!Number.isFinite(roof) || roof > y - extents[1]) return false;
      }
    for (const box of cells.get(key(cell(x), cell(z))) ?? [])
      if (box.top > y - extents[1] && box.bottom < y + extents[1] && box.overlaps(x, z, 6.75))
        return false;
    return true;
  }
  return {
    heightAt,
    solid: ([x, , z]: Vec3, floor: number) => floor > levelAt(x, z),
    traffic,
    move: live.move,
    floor,
    accepts,
    sight,
    dispose() {
      traffic.destroy();
      live.clear();
      cells.clear();
      ticket?.release();
    },
  };
}

export type Landscape = ReturnType<typeof landscape>;
