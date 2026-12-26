import { component, event, type Step, type World } from "@crystal/core";
import {
  type BodyOptions,
  type PhysicsOptions,
  type Pose,
  pose,
  previousPose,
  previousWheels,
  type VehicleOptions,
} from "@crystal/physics";
import { courseLength, distanceToRoad, road, roadBodies, station, trackPosition } from "./road.ts";

export const gates = [
  [146, 3.35],
  [330, -3.6],
  [542, -3.6],
  [715, 3.35],
  [960, 3.35],
  [1150, -3.35],
  [1330, -3.35],
  [1540, 3.35],
  [1720, 0],
] as const;
export const gateHalfWidth = 2.05;
export const sectors = [460, 884, 1380, courseLength];
export const launchTime = 3;
export const mass = 1220;
export const chassisHeight = 1.0033;
export const steering = { steer: 0.51, steerFade: 15.5 };
export const liveries = [
  { name: "NOVA", paint: [1, 0.063, 0.009], grid: [0, 0], top: 52.5 },
  { name: "IRIS", paint: [0.038, 0.26, 0.94], grid: [10, -3.45], top: 49.5 },
  { name: "KAITO", paint: [0.74, 0.82, 0.9], grid: [13, 3.45], top: 51.0 },
  { name: "ZEPHYR", paint: [0.95, 0.64, 0.024], grid: [24, -3.45], top: 54.0 },
  { name: "MARA", paint: [0.23, 0.015, 0.52], grid: [28, 3.45], top: 56.5 },
] as const;

export type DriveInput = {
  type: "drive";
  gas: number;
  left: number;
  brake: number;
  boost: boolean;
  handbrake: boolean;
};
export type RaceInput =
  | DriveInput
  | { type: "launch" | "recover" | "restart" | "camera" | "assist" | "hud" }
  | { type: "look"; yaw: number; pitch: number };
export const coast: DriveInput = {
  type: "drive",
  gas: 0,
  left: 0,
  brake: 0,
  boost: false,
  handbrake: false,
};
export type RaceStep = Step<RaceInput>;
export type Phase = "showcase" | "countdown" | "race" | "finish";

export function session(cars: number[], rails: number) {
  return {
    cars,
    rails,
    phase: "showcase" as Phase,
    clock: 0,
    elapsed: 0,
    splits: [] as number[],
    control: coast,
    assisted: true,
    hud: true,
    camera: 0,
    look: [0, 0] as [number, number],
    highlight: "",
    flash: 0,
    crash: 0,
    summary: 0,
  };
}
export type Session = ReturnType<typeof session>;
export function driver(index: number) {
  const [distance, lane] = liveries[index].grid;
  return {
    index,
    distance: Number(distance),
    lane: Number(lane),
    goal: Number(lane),
    place: liveries.length - index,
    speed: 0,
    heading: road(distance).yaw,
    charge: index === 0 ? 0.22 : 0,
    boost: 0,
    draft: 0,
    brake: 1,
    passing: false,
    steer: 0,
    recoveries: 0,
    immobile: 0,
    done: 0,
    gates: 0,
    chain: 0,
    peak: 0,
    drift: 0,
    lastGate: -1,
    penalty: 0,
  };
}
export type Driver = ReturnType<typeof driver>;
export const race = component<Session>("saltline.race");
export const racer = component<Driver>("saltline.driver");
export const cue = event<
  "start" | "count" | "finish" | "charge" | "nitro" | "bump" | "pass" | "split" | "recover"
>("saltline.cue");

export function roadPose({ position, rotation }: Pose, hint: number) {
  const [x, y, z, w] = rotation;
  const distance = station(position, hint);
  const lane = distanceToRoad(position, distance);
  const heading = Math.atan2(2 * (x * z + y * w), 1 - 2 * (x * x + y * y));
  return { distance, lane, heading };
}

export function spawn(distance: number, lane: number): Pose {
  const { yaw } = road(distance);
  return {
    position: trackPosition(distance, lane, chassisHeight + 0.02),
    rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
  };
}

export function startGrid(world: World) {
  const deck = world.create(),
    rails = world.create();
  const bodies = roadBodies(deck, rails);
  const vehicles: VehicleOptions[] = [];
  const cars = liveries.map((_, index) => {
    const state = driver(index),
      id = world.create();
    const initial = spawn(state.distance, state.lane);
    const body: BodyOptions = {
      ...initial,
      id,
      motion: "dynamic",
      shape: { type: "box", halfExtents: [0.967, 0.28, 2.17] },
      continuous: true,
      mass,
      friction: 0.14,
      restitution: 0.02,
    };
    bodies.push(body);
    vehicles.push({
      id,
      ...steering,
      drive: "all",
      steerRate: 5,
      torque: 940,
      centerDrop: 0.56,
      antiRoll: 3200,
      grip: 2.15,
      maxRoll: 0.36,
    });
    world.set(id, pose, initial);
    world.set(id, previousPose, { ...initial });
    world.set(id, previousWheels, null);
    world.set(id, racer, state);
    return id;
  });
  world.set(world.create(), race, session(cars, rails));
  const physics: PhysicsOptions = {
    bodies,
    vehicles,
    watchContacts: [rails, ...cars.slice(1)].map((id) => [cars[0], id]),
  };
  return { cars, physics };
}
