import type { Entity, Plugin, Step, World } from "@crystal/core";
import { pose, type Vec3 } from "@crystal/physics";
import { type Flight, flight, flightEvent } from "../flight/index.ts";
import { control } from "./control.ts";
import type { Safety } from "./director.ts";
import { distance, itinerary } from "./route.ts";
import {
  type Contact,
  type Mission,
  reading,
  type SurveyInput,
  start,
  station,
  survey,
  surveyEvent,
} from "./state.ts";

export {
  type Mission,
  progress,
  type SurveyInput,
  score,
  station,
  survey,
  surveyEvent,
} from "./state.ts";

import { beside, contracts, receiver, sampleTrial } from "./trials.ts";

type Emit = (event: "gate" | "lock" | "lost" | "link" | "depart" | "totality" | "report") => void;

function advance(s: Mission, c: Contact, f: Flight, at: Vec3, emit: Emit) {
  const task = itinerary[s.leg];
  const gate = task.path[s.node];
  if (gate) {
    const horizontal = Math.hypot(at[0] - gate[0], at[2] - gate[2]);
    const pass = Math.min(174, Math.max(67, f.speed * 0.46));
    if (horizontal < pass) {
      if (distance(at, gate) < pass * 1.18) {
        c.hits++;
        s.contacts++;
        emit("gate");
      }
      s.node++;
    }
  }
  const dest = task.target;
  const range = Math.hypot(at[0] - dest[0], at[2] - dest[2]);
  const locked =
    range < task.radius && Math.abs(at[1] - dest[1]) < task.vertical && f.speed <= task.speed;
  if (s.locked !== locked) emit(locked ? "lock" : "lost");
  s.locked = locked;
  if (!locked) s.scanning = false;
  c.samples = Math.max(0, c.samples + (s.scanning && locked ? 1 : -2));
  c.signal = c.samples / task.samples;
  if (c.samples < task.samples) return;
  c.linkedAt = s.elapsed;
  s.phase = "link";
  s.cut++;
  s.age = 0;
  s.node = task.path.length;
  s.locked = false;
  s.scanning = false;
  emit("link");
}

function transition(s: Mission, emit: Emit) {
  if (s.phase === "link" && s.age >= 147) {
    s.age = 0;
    if (s.leg === itinerary.length - 1) {
      s.phase = "totality";
      s.cut++;
      emit("totality");
    } else {
      s.cut++;
      s.leg++;
      s.node = 0;
      s.phase = "flight";
      emit("depart");
    }
  } else if (s.phase === "totality" && s.age >= 840) {
    s.phase = "report";
    s.age = 0;
    emit("report");
  }
}

function after({ world, events }: Step<SurveyInput>) {
  const s = world.singleton(survey);
  const f = world.require(s.pilot, flight);
  const at = world.require(s.pilot, pose).position;
  const from = s.last;
  const moved = distance(at, from);
  const emit: Emit = (type) => events.emit(surveyEvent, { type, leg: s.leg, point: at });
  s.last = at;
  s.age++;
  if (
    events.read(flightEvent).some(({ value }) => value.type === "warp" || value.type === "reset")
  ) {
    s.cut++;
    return;
  }
  if (s.phase === "roam") {
    const j = s.journal;
    const task = contracts[j.selected];
    s.locked =
      !f.crashed &&
      !j.seals[j.selected] &&
      ((task?.id === "beacon" && receiver(at, f.speed)) ||
        (task?.id === "leviathan" && j.stage === "hold" && s.director && beside(at)));
    if (!s.locked) s.scanning = false;
    if (sampleTrial(j, f, from, at, s.scanning)) {
      if (task.id === "leviathan") s.director = false;
      s.locked = false;
      s.scanning = false;
      events.emit(surveyEvent, { type: "trial", leg: s.leg, point: at });
    }
    return;
  }
  if (s.phase !== "flight") {
    transition(s, emit);
    return;
  }
  s.elapsed++;
  if (f.crashed) {
    s.locked = false;
    return;
  }
  s.distance += moved;
  s.peak = Math.max(s.peak, f.speed);
  if (f.speed > 60 && f.clearance < 24) s.low += moved;
  if (!s.director) s.manual += moved;
  const c = world.require(s.stations[s.leg], station);
  advance(s, c, f, at, emit);
}

export function startSurvey(world: World, id: Entity, safety: Safety): Plugin<SurveyInput> {
  const stations = itinerary.map((_, i) => {
    const entity = world.create();
    world.set(entity, station, reading(i));
    return entity;
  });
  const run = world.create();
  world.set(run, survey, start(id, stations, world.require(id, pose).position));
  return {
    name: "heliograph.survey",
    requires: ["heliograph.flight"],
    systems: [
      { phase: "input", run: (step) => control(step, safety) },
      { phase: "late", run: after },
    ],
    dispose() {
      for (const slot of stations) world.destroy(slot);
      world.destroy(run);
    },
  };
}
