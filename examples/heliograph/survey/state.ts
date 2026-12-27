import { component, type Entity, event, type Optional, type World } from "@crystal/core";
import { pose, type Vec3 } from "@crystal/physics";
import { flight, type Warp } from "../flight/index.ts";
import type { Tour, TourInput } from "../tour/control.ts";
import type { Choice } from "../weather/cycle.ts";
import { instrument } from "./instrument.ts";
import { aim, bearing, distance, gates, itinerary, routeLength } from "./route.ts";
import type { ScopeAction } from "./scope.ts";
import { type Journal, logbook, type Site } from "./trials.ts";

export interface Axes {
  thrust: number;
  brake: boolean;
  turn: number;
  lift: number;
  pitch: number;
  boost: boolean;
}

export type SurveyInput =
  | TourInput
  | Choice
  | { type: ScopeAction }
  | {
      type:
        | "launch"
        | "guide"
        | "recover"
        | "restart"
        | "assist"
        | "hud"
        | "map"
        | "jobs"
        | "camera"
        | "skip"
        | "zoomIn"
        | "zoomOut"
        | "home"
        | "roam";
    }
  | ({ type: "axes" } & Axes)
  | { type: "scan"; down: boolean }
  | { type: "look"; yaw: number; pitch: number }
  | { type: "track"; site: Site }
  | { type: "pin"; x: number; z: number }
  | { type: "jump"; warp: Warp };

type Phase = "dock" | "flight" | "link" | "totality" | "report" | "roam";

export interface Mission {
  pilot: Entity;
  stations: Entity[];
  phase: Phase;
  elapsed: number;
  age: number;
  director: boolean;
  assist: boolean;
  axes: Axes;
  scanning: boolean;
  blockedUntil: number;
  locked: boolean;
  hud: boolean;
  scope: boolean;
  tour: Optional<Tour>;
  map: boolean;
  zoom: number;
  marker: Optional<{ x: number; z: number }>;
  camera: number;
  look: { yaw: number; pitch: number };
  journal: Journal;
  leg: number;
  node: number;
  recoveries: number;
  distance: number;
  peak: number;
  low: number;
  contacts: number;
  manual: number;
  practice: boolean;
  last: Vec3;
  cut: number;
}
export interface Contact {
  index: number;
  samples: number;
  signal: number;
  hits: number;
  linkedAt: number;
}

export const survey = component<Mission>("survey.mission");
export const station = component<Contact>("survey.contact");
export const surveyEvent = event<{
  type:
    | "launch"
    | "gate"
    | "lock"
    | "lost"
    | "link"
    | "depart"
    | "totality"
    | "report"
    | "recover"
    | "roam"
    | "trial"
    | "ready";
  leg: number;
  point: Vec3;
}>("survey.signal");

export function rest(): Axes {
  return { thrust: 0, brake: false, turn: 0, lift: 0, pitch: 0, boost: false };
}
export function start(pilot: Entity, stations: Entity[], position: Vec3): Mission {
  return {
    pilot,
    stations,
    phase: "dock",
    journal: logbook(),
    elapsed: 0,
    age: 0,
    director: false,
    assist: true,
    axes: rest(),
    scanning: false,
    blockedUntil: 0,
    locked: false,
    hud: true,
    scope: false,
    tour: undefined,
    map: false,
    zoom: 0,
    marker: undefined,
    camera: 0,
    look: { yaw: 0, pitch: 0 },
    leg: 0,
    node: 0,
    recoveries: 0,
    distance: 0,
    peak: 0,
    low: 0,
    contacts: 0,
    manual: 0,
    practice: false,
    last: position,
    cut: 0,
  };
}
export function reading(index: number): Contact {
  return { index, samples: 0, signal: 0, hits: 0, linkedAt: 0 };
}
export function score(s: Mission) {
  const bonus =
    s.contacts * 94 +
    Math.min(900, Math.floor(s.low / 4)) +
    Math.floor(s.peak) +
    Math.min(1430, Math.floor(s.manual / 9));
  const penalty = s.recoveries * 225 + Math.max(0, Math.floor(s.elapsed / 60) - 370) * 3;
  const total = Math.max(0, Math.min(10000, 3850 + bonus - penalty));
  const grade = s.practice
    ? "·"
    : total >= 9560
      ? "S"
      : total >= 8250
        ? "A"
        : total >= 6950
          ? "B"
          : "C";
  return { grade, total };
}

export function progress(world: World) {
  const s = world.singleton(survey);
  const at = world.require(s.pilot, pose).position;
  const aircraft = world.require(s.pilot, flight);
  const field = instrument(s.journal, aircraft, at, s.locked);
  const current = itinerary[s.leg];
  const node = aim(s.leg, s.node);
  const remaining = distance(at, node) + routeLength(s.leg, s.node + 1);
  const stationData = s.stations.map((id) => ({ ...world.require(id, station) }));
  const { last: _, stations: __, marker, tour, ...session } = s;
  return {
    ...session,
    ...(marker && { marker }),
    ...(tour && { tour: { ...tour } }),
    stationData,
    position: at,
    flight: aircraft,
    ...(field && { field }),
    waypoint: { position: node, heading: bearing(at, node), range: distance(at, node) },
    target: {
      station: current.key,
      code: current.code,
      position: current.target,
      range: distance(at, current.target),
      remaining,
    },
    score: score(s),
    gates,
  };
}
