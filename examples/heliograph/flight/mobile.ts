import type { Step, World } from "@crystal/core";
import { quaternion, transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { type BodyOptions, force, pose } from "@crystal/physics";
import { ResourceScope } from "@crystal/resources";

type Box = { center: Vec3; size: Vec3 };
export interface TrafficRoute {
  readonly name: string;
  readonly hulls: readonly Box[];
  at(time: number): { position: Vec3; rotation: Vec3 };
}

function track(route: TrafficRoute) {
  const { position, rotation } = route.at(0);
  const axes = quaternion(rotation);
  return { route, axes, model: transform(position, axes) };
}
type Track = ReturnType<typeof track>;

function part(world: World, scope: ResourceScope, owner: Track, index: number) {
  const { center, size } = owner.route.hulls[index];
  if (size.some((s) => !Number.isFinite(s) || s <= 0)) throw RangeError("Invalid moving hull");
  const initial = transformPoint(owner.model, center);
  const id = world.create();
  scope.defer(() => world.destroy(id));
  world.set(id, pose, { position: initial, rotation: owner.axes });
  const half: Vec3 = [size[0] * 0.5, size[1] * 0.5, size[2] * 0.5];
  const body: BodyOptions = {
    id,
    motion: "kinematic",
    shape: { type: "box", halfExtents: half },
    position: initial,
    rotation: owner.axes,
    friction: 0.18,
    restitution: 0.03,
  };
  return { body, center, half, owner, index, position: initial };
}
type Part = ReturnType<typeof part>;

// Project the observer's safety cylinder onto each local box axis. Roll and
// pitch matter at the top of a moving mast even when its deck is nearly flat.
function inside(item: Part, x: number, y: number, z: number, radius: number, height: number) {
  const m = item.owner.model;
  const dx = x - item.position[0],
    dy = y - item.position[1],
    dz = z - item.position[2];
  for (let k = 0; k < 3; k++) {
    const j = k * 4;
    const u = m[j],
      v = m[j + 1],
      w = m[j + 2];
    const extent = item.half[k] + radius * Math.hypot(u, w) + Math.abs(v) * height;
    if (Math.abs(dx * u + dy * v + dz * w) > extent) return false;
  }
  return true;
}

export function movingHulls(world: World, routes: readonly TrafficRoute[] = []) {
  return ResourceScope.build((scope) => {
    const tracks = routes.map(track);
    const parts = tracks.flatMap((owner) =>
      owner.route.hulls.map((_, i) => part(world, scope, owner, i)),
    );
    function advance({ events, tick, dt }: Step<unknown>) {
      for (const track of tracks) {
        const { position, rotation } = track.route.at(tick * dt);
        track.axes = quaternion(rotation);
        track.model = transform(position, track.axes);
      }
      for (const piece of parts) {
        piece.position = transformPoint(piece.owner.model, piece.center);
        events.emit(force, {
          type: "move",
          id: piece.body.id,
          position: piece.position,
          rotation: piece.owner.axes,
        });
      }
    }
    function intersects(x: number, y: number, z: number, radius: number, height: number) {
      for (const item of parts) if (inside(item, x, y, z, radius, height)) return true;
      return false;
    }
    function inspect() {
      return parts.map(({ owner, index, body }) => {
        const { name, hulls } = owner.route;
        const { position, rotation } = world.require(body.id, pose);
        return {
          id: body.id,
          route: name,
          part: index,
          size: hulls[index].size,
          position,
          rotation,
        };
      });
    }
    return { advance, inspect, intersects, bodies: parts.map((p) => p.body) };
  });
}
