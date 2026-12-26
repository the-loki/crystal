import { component, event } from "@crystal/core";
import type { Vec3 } from "@crystal/physics";
import { gearClearance } from "../craft/landing.ts";
import type { Warp } from "./terrain.ts";

export interface Pilot {
  throttle: number;
  turn: number;
  pitch: number;
  lift: number;
  boost: boolean;
  hover: boolean;
  assist: boolean;
  reset: boolean;
  warp?: Warp;
}

export interface Flight {
  heading: number;
  pitch: number;
  bank: number;
  speed: number;
  climb: number;
  clearance: number;
  throttle: number;
  boost: number;
  hover: number;
  gear: number;
  grounded: boolean;
  crashed: boolean;
  impact: number;
  velocity: Vec3;
}

export type FlightEvent = {
  type: "takeoff" | "land" | "scrape" | "crash" | "warp" | "rejected" | "reset";
  position: Vec3;
  speed: number;
  impact: number;
};

export const pilot = component<Pilot>("heliograph.pilot");
export const flight = component<Flight>("heliograph.flight");
export const flightEvent = event<FlightEvent>("heliograph.flightEvent");

export function neutral(): Pilot {
  return {
    throttle: 0,
    turn: 0,
    pitch: 0,
    lift: 0,
    boost: false,
    hover: true,
    assist: true,
    reset: false,
  };
}

export function wrap(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function initial(heading: number, clearance: number, solid: boolean): Flight {
  return {
    heading: wrap(heading),
    pitch: 0,
    bank: 0,
    speed: 0,
    climb: 0,
    clearance,
    throttle: 0,
    boost: 0,
    hover: 1,
    gear: 1,
    grounded: solid && clearance <= gearClearance + 0.07,
    crashed: false,
    impact: 0,
    velocity: [0, 0, 0],
  };
}
