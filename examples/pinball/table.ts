import { component, type World } from "@crystal/engine";
import type { Vec2, Vec3 } from "@crystal/geometry";
import { type BodyOptions, type PhysicsOptions, pose, type Quat } from "@crystal/physics";

export const hz = 120;
export const radius = 0.32;
export const start: Vec3 = [5.3, -6.55, radius];
export const center = -0.65;
export const pivotY = -6.52;
export const batLength = 2.26;
export const pivotX = (side: number) => center + side * 2.73;
export type Side = -1 | 1;
export const sides = [-1, 1] as const;
export const flipper = component<{
  side: Side;
  raised: number;
  pressed: boolean;
  pulse: number;
  rising: boolean;
  touching: boolean;
}>("pinball.flipper");
export const ball = component<{ id: number; previousY: number }>("pinball.ball");
export const target = component<{
  kind: "drum" | "lantern" | "sling" | "gate";
  index: number;
  hit: number;
  lit: boolean;
  points: number;
}>("pinball.target");

export const drums: Vec2[] = [
  [-2.7, 4.42],
  [1.4, 4.42],
  [center, 2.2],
];
export const drumRadius = 0.99;
export const walls: Vec2[] = [
  [-3.38, -6.33],
  [-5.87, -4.97],
  [-5.87, 6.1],
  [-5.72, 7.12],
  [-5.24, 8.07],
  [-4.5, 8.79],
  [-3.55, 9.21],
  [-2.62, 9.35],
  [2.62, 9.35],
  [3.55, 9.21],
  [4.5, 8.79],
  [5.24, 8.07],
  [5.72, 7.12],
  [5.87, 6.1],
  [5.87, -8.92],
];
export const divider: Vec2[] = [
  [4.57, -8.92],
  [4.57, 6.1],
];
export const rightChute: Vec2[] = [
  [2.08, -6.33],
  [4.57, -4.97],
];
export const rails = [walls, divider, rightChute];
export const sling = (side: number): Vec2[] => [
  [center + side * 3.86, -2.07],
  [center + side * 2.26, -4.78],
  [center + side * 3.8, -4.02],
];

function rotation(angle: number): Quat {
  return [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)];
}

export function batPose(side: number, raised: number) {
  const angle = -0.45 + 0.99 * raised;
  const x = pivotX(side) - side * batLength * 0.5 * Math.cos(angle);
  const y = pivotY + batLength * 0.5 * Math.sin(angle);
  const position: Vec3 = [x, y, radius];
  return { position, rotation: rotation(side * (Math.PI / 2 - angle)) };
}

function segment([x, y]: Vec2, [u, v]: Vec2, thickness: number) {
  const position: Vec3 = [(x + u) / 2, (y + v) / 2, radius];
  const shape: BodyOptions["shape"] = {
    type: "capsule",
    radius: thickness,
    halfHeight: Math.hypot(u - x, v - y) / 2,
  };
  return { position, shape, rotation: rotation(Math.atan2(v - y, u - x) - Math.PI / 2) };
}

function populate(world: World, bodies: BodyOptions[]) {
  function add(body: Omit<BodyOptions, "id">) {
    const id = world.create();
    bodies.push({ id, friction: 0.09, ...body });
    const { position, rotation = [0, 0, 0, 1] } = body;
    world.set(id, pose, { position, rotation });
    return id;
  }
  const id = add({
    motion: "dynamic",
    shape: { type: "sphere", radius },
    position: start,
    plane2D: true,
    mass: 1,
    continuous: true,
    restitution: 0.22,
  });
  world.set(id, ball, { id, previousY: start[1] });
  for (const path of rails) {
    for (let i = 1; i < path.length; i++)
      add({ motion: "static", ...segment(path[i - 1], path[i], 0.11), restitution: 0.48 });
  }
  for (const side of sides) {
    const bat = add({
      motion: "kinematic",
      shape: { type: "capsule", radius: 0.255, halfHeight: batLength / 2 },
      ...batPose(side, 0),
      restitution: 0.58,
    });
    world.set(bat, flipper, {
      side,
      pressed: false,
      raised: 0,
      pulse: 0,
      rising: false,
      touching: false,
    });
    const [a, b, c] = sling(side);
    const rubber = add({ motion: "static", ...segment(a, b, 0.15), restitution: 0.88 });
    world.set(rubber, target, makeTarget("sling", side));
    for (const tip of [a, b])
      add({ motion: "static", ...segment(tip, c, 0.15), restitution: 0.52 });
  }
}

function makeTarget(kind: "drum" | "gate" | "sling" | "lantern", index: number) {
  return { kind, index, hit: -hz, lit: false, points: 0 };
}

function addTargets(world: World, bodies: BodyOptions[]) {
  function circle(kind: "drum" | "lantern" | "gate", index: number, [x, y]: Vec2, r: number) {
    const id = world.create();
    const position: Vec3 = [x, y, radius];
    bodies.push({
      id,
      position,
      motion: "static",
      shape: { type: "sphere", radius: r },
      sensor: kind === "gate",
      friction: 0.06,
      restitution: 0.95,
    });
    world
      .set(id, pose, { position, rotation: [0, 0, 0, 1] })
      .set(id, target, makeTarget(kind, index));
  }
  for (const [i, xy] of drums.entries()) circle("drum", i, xy, drumRadius);
  for (const side of sides) {
    for (let i = 0; i < 3; i++)
      circle("lantern", side * (i + 1), [center + side * 4.75, 1.96 - i * 1.22], 0.43);
  }
  for (let i = -1; i <= 1; i++) circle("gate", i, [center + i * 1.95, 8.05], 0.46);
}

export function buildTable(world: World): PhysicsOptions {
  const bodies: BodyOptions[] = [];
  populate(world, bodies);
  addTargets(world, bodies);
  const { id } = world.singleton(ball);
  const watchContacts: [number, number][] = [];
  world.query(target).each((other) => watchContacts.push([id, other]));
  world.query(flipper).each((other) => watchContacts.push([id, other]));
  return { gravity: [0, -20, 0], bodies, watchContacts, timeStep: 1 / hz };
}
