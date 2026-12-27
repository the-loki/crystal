import type { Plugin, Step, World } from "@crystal/core";
import {
  bodyVelocity,
  force,
  type PhysicsOptions,
  pose,
  previousPose,
  type Vec3,
} from "@crystal/physics";
import { gearClearance } from "../craft/landing.ts";
import { airframe, dt, turnRate } from "./attitude.ts";
import { guide } from "./guidance.ts";
import {
  type Flight,
  type FlightEvent,
  flight,
  flightEvent,
  initial,
  neutral,
  type Pilot,
  pilot,
} from "./state.ts";
import { extents, type FlightOptions, type Landscape, landscape, type Warp } from "./terrain.ts";

export type { Collider, FlightOptions, Warp } from "./terrain.ts";
export { type Flight, type FlightEvent, flight, flightEvent, type Pilot, pilot };

const apron: Vec3 = [2048, 512.32 + gearClearance, 8480];
const gravity = 9.81;

function fresh(land: Landscape, { position, heading }: Warp) {
  const floor = land.floor(position);
  return initial(heading, position[1] - floor, land.solid(position, floor));
}

function valid(p: Pilot) {
  const axis = (n: number) => Number.isFinite(n) && Math.abs(n) <= 1;
  return axis(p.turn) && axis(p.pitch) && axis(p.lift) && axis(p.throttle) && p.throttle >= 0;
}

function report(step: Step<unknown>, type: FlightEvent["type"], s: Flight, position: Vec3) {
  step.events.emit(flightEvent, { type, position, speed: s.speed, impact: s.impact });
}

function transfer(
  step: Step<unknown>,
  id: number,
  s: Flight,
  p: Pilot,
  land: Landscape,
  home: Warp,
) {
  const target = p.warp ?? home;
  const kind = p.warp ? "warp" : "reset";
  delete p.warp;
  p.reset = false;
  if (!land.accepts(target)) {
    report(step, "rejected", s, step.world.require(id, pose).position);
    return false;
  }
  Object.assign(s, fresh(land, target));
  Object.assign(p, neutral());
  land.move(target.position);
  step.events.emit(force, {
    type: "teleport",
    id,
    position: target.position,
    rotation: airframe(s.heading, 0, 0),
  });
  step.events.emit(force, { type: "velocity", id, velocity: [0, gravity * dt, 0] });
  report(step, kind, s, target.position);
  return true;
}

function update(step: Step<unknown>, id: number, land: Landscape, home: Warp) {
  const { world, events } = step;
  const p = world.require(id, pilot),
    s = world.require(id, flight);
  const { position, rotation } = world.require(id, pose);
  if ((p.reset || p.warp) && transfer(step, id, s, p, land, home)) return;
  if (!valid(p)) throw RangeError("Invalid flight controls");
  land.move(position);
  if (s.crashed) {
    s.throttle = Math.max(0, s.throttle - 2 * dt);
    s.boost = Math.max(0, s.boost - 3 * dt);
    s.hover = Math.max(0, s.hover - 2 * dt);
    return;
  }
  const v = guide(s, p, position, land);
  const angularVelocity = turnRate(rotation, airframe(s.heading, s.pitch, s.bank));
  s.velocity = v;
  events.emit(force, {
    type: "velocity",
    id,
    velocity: [v[0], v[1] + gravity * dt, v[2]],
    angularVelocity,
  });
}

function after(step: Step<unknown>, id: number, land: Landscape) {
  const { world, events } = step;
  if (events.read(force).some(({ value }) => value.type === "teleport" && value.id === id)) return;
  const s = world.require(id, flight);
  const { position: at } = world.require(id, pose);
  const [dx, dy, dz] = world.require(id, bodyVelocity).velocity;
  const miss = Math.hypot(dx - s.velocity[0], dy - s.velocity[1], dz - s.velocity[2]);
  const floor = land.floor(at);
  s.velocity = [dx, dy, dz];
  s.clearance = at[1] - floor;
  s.speed = Math.hypot(dx, dz);
  s.climb = dy;
  if (s.crashed) return;
  if (miss > 32) {
    s.crashed = true;
    s.impact = miss;
    s.grounded = false;
    report(step, "crash", s, at);
    return;
  }
  if (miss > 2.4 && s.impact < 0.14) {
    s.impact = miss;
    report(step, "scrape", s, at);
  } else s.impact *= Math.exp(-6 * dt);
  const grounded =
    land.solid(at, floor) &&
    s.clearance < gearClearance + 0.078 &&
    s.speed < 3 &&
    Math.abs(dy) < 1.6;
  if (grounded !== s.grounded) report(step, grounded ? "land" : "takeoff", s, at);
  s.grounded = grounded;
}

export function createFlight<Input = never>(world: World, options: FlightOptions) {
  const land = landscape(world, options);
  const home: Warp = { position: options.spawn ?? apron, heading: 0 };
  if (!land.accepts(home)) {
    land.dispose();
    throw RangeError("Unsafe aircraft spawn");
  }
  const id = world.create();
  const { position } = home;
  const rotation = airframe(0, 0, 0);
  world.set(id, pose, { position, rotation }).set(id, previousPose, { position, rotation });
  world.set(id, pilot, neutral()).set(id, flight, fresh(land, home));
  const physics: PhysicsOptions = {
    timeStep: dt,
    gravity: [0, -gravity, 0],
    watchContacts: land.traffic.bodies.map((body) => [id, body.id]),
    bodies: [
      ...land.traffic.bodies,
      {
        id,
        motion: "dynamic",
        mass: 1680,
        shape: { type: "box", halfExtents: extents },
        continuous: true,
        reportVelocity: true,
        position,
        rotation,
        friction: 0.04,
        restitution: 0.03,
      },
    ],
  };
  const plugin: Plugin<Input> = {
    name: "heliograph.flight",
    requires: ["physics"],
    systems: [
      { phase: "update", run: land.traffic.advance },
      { phase: "update", run: (step) => update(step, id, land, home) },
      { phase: "late", run: (step) => after(step, id, land) },
    ],
    dispose() {
      land.dispose();
      world.destroy(id);
    },
  };
  return {
    id,
    physics,
    plugin,
    canWarp: land.accepts,
    sight: land.sight,
    moving: land.traffic.inspect,
  };
}
