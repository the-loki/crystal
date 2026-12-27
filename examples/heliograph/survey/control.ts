import type { Step } from "@crystal/core";
import { pose, type Vec3 } from "@crystal/physics";
import { flight, type Pilot, pilot } from "../flight/index.ts";
import { neutral } from "../flight/state.ts";
import { direct, rollFilm } from "../tour/control.ts";
import { approach, checkpoint, cruiseLevels, type Safety, steer } from "./director.ts";
import { optics } from "./scope.ts";
import {
  type Axes,
  type Mission,
  reading,
  rest,
  type SurveyInput,
  start,
  station,
  survey,
  surveyEvent,
} from "./state.ts";
import { contracts, enter, resetPass } from "./trials.ts";

function hand(p: Pilot, axes: Axes, assist: boolean) {
  const { thrust, turn, lift, pitch, boost, brake } = axes;
  Object.assign(p, {
    throttle: thrust,
    turn,
    lift,
    pitch,
    boost,
    hover: brake || (!boost && thrust < 0.015),
    assist,
  });
}

function reset({ world }: Step<SurveyInput>, s: Mission, p: Pilot, at: Vec3) {
  p.reset = true;
  delete p.warp;
  const cut = s.cut + 1;
  Object.assign(s, start(s.pilot, s.stations, at), { cut });
  for (const [i, id] of s.stations.entries()) Object.assign(world.require(id, station), reading(i));
}

function animate(s: Mission, input: SurveyInput) {
  switch (input.type) {
    case "hud":
      s.hud = !s.hud;
      break;
    case "map":
      s.scope = false;
      s.map = !s.map;
      break;
    case "jobs":
      if (s.map && s.phase === "roam") s.journal.page = 1 - s.journal.page;
      break;
    case "zoomIn":
    case "zoomOut":
      if (s.map) s.zoom = Math.max(0, Math.min(4, s.zoom + (input.type === "zoomIn" ? 1 : -1)));
      break;
    case "home":
      if (s.map) {
        s.zoom = 0;
        s.marker = undefined;
      }
      break;
    case "pin":
      if (s.phase === "roam") {
        s.director = false;
        s.journal.selected = -1;
        resetPass(s.journal);
      }
      s.marker = { x: input.x, z: input.z };
      break;
    case "camera":
      s.camera = (s.camera + 1) % 3;
      s.cut++;
      break;
    case "look":
      s.look = { yaw: input.yaw, pitch: input.pitch };
      break;
    case "scan":
      s.scanning = input.down && s.locked;
      if (input.down && !s.locked) s.blockedUntil = s.elapsed + 98;
      break;
    case "skip":
      if (s.phase === "link" || s.phase === "totality") s.age = 1e4;
      break;
  }
}

function interruptPass(s: Mission) {
  if (s.phase === "roam") {
    s.journal.stage = "departure";
    resetPass(s.journal);
  }
  s.axes = rest();
  s.locked = false;
  s.scanning = false;
}

function command(
  step: Step<SurveyInput>,
  s: Mission,
  p: Pilot,
  at: Vec3,
  input: SurveyInput,
  safety: Safety,
) {
  if (direct(s, input) || optics(s, step.events, input.type)) return;
  function track(site: (typeof contracts)[number]["id"]) {
    enter(s.journal, site, at);
    Object.assign(s.journal, cruiseLevels(safety, at, contracts[s.journal.selected].approach));
  }
  function launch(director: boolean) {
    s.phase = "flight";
    s.age = 0;
    s.director = director;
    s.map = false;
    s.look = { yaw: 0, pitch: 0 };
    step.events.emit(surveyEvent, { type: "launch", leg: 0, point: at });
  }
  switch (input.type) {
    case "restart":
      reset(step, s, p, at);
      break;
    case "launch":
      if (s.phase === "dock") launch(true);
      else if (s.phase === "link" || s.phase === "totality") s.age = 1e4;
      else if (s.phase === "report") reset(step, s, p, at);
      break;
    case "track": {
      if (s.phase !== "dock" && s.phase !== "report" && s.phase !== "roam") break;
      if (s.phase !== "roam") s.cut++;
      s.phase = "roam";
      s.age = 0;
      s.axes = rest();
      s.map = false;
      s.director = true;
      s.scanning = false;
      s.locked = false;
      s.marker = undefined;
      s.look = { yaw: 0, pitch: 0 };
      track(input.site);
      step.events.emit(surveyEvent, { type: "roam", leg: s.leg, point: at });
      break;
    }
    case "guide":
      if (s.phase === "dock") launch(true);
      else if (s.phase === "flight") s.director = !s.director;
      else if (s.phase === "roam" && s.journal.selected >= 0) {
        if (!s.director) track(contracts[s.journal.selected].id);
        s.director = !s.director;
      }
      break;
    case "assist":
      s.assist = !s.assist;
      break;
    case "axes": {
      const { type: _, ...axes } = input;
      s.axes = axes;
      if (s.phase === "dock" && (axes.thrust > 0.1 || axes.boost || axes.lift > 0.1)) launch(false);
      if (
        axes.thrust > 0.05 ||
        axes.brake ||
        axes.boost ||
        Math.max(Math.abs(axes.turn), Math.abs(axes.lift), Math.abs(axes.pitch)) > 0.07
      )
        s.director = false;
      break;
    }
    case "roam":
      if (s.phase === "report" || s.phase === "dock") {
        s.phase = "roam";
        s.director = false;
        s.age = 0;
        s.cut++;
        step.events.emit(surveyEvent, { type: "roam", leg: s.leg, point: at });
      }
      break;
    case "recover":
      if (s.phase === "flight" || s.phase === "roam") {
        if (s.phase === "roam") {
          p.reset = true;
          delete p.warp;
        } else p.warp = checkpoint(safety, s);
        s.director = s.phase === "flight";
        interruptPass(s);
        s.recoveries++;
        step.events.emit(surveyEvent, { type: "recover", leg: s.leg, point: at });
      }
      break;
    case "jump":
      if (!safety.canWarp(input.warp)) break;
      p.warp = input.warp;
      s.phase = "roam";
      s.practice = true;
      s.age = 0;
      s.director = false;
      interruptPass(s);
      break;
    default:
      animate(s, input);
  }
}

export function control(step: Step<SurveyInput>, safety: Safety) {
  const { world } = step;
  const s = world.singleton(survey);
  const p = world.require(s.pilot, pilot);
  const f = world.require(s.pilot, flight);
  const at = world.require(s.pilot, pose).position;
  rollFilm(s);
  for (const input of step.inputs) command(step, s, p, at, input, safety);
  if (p.reset || p.warp || f.crashed) return;
  if (s.phase === "flight" && s.director) steer(s, f, p, at);
  else if (s.phase === "roam" && s.director) {
    const held = s.journal.stage === "hold";
    approach(s, f, p, at);
    if (!held && s.journal.stage === "hold")
      step.events.emit(surveyEvent, { type: "ready", leg: s.leg, point: at });
  } else if (s.phase === "flight" || s.phase === "roam") hand(p, s.axes, s.assist);
  else Object.assign(p, neutral());
}
