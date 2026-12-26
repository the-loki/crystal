import type { Plugin } from "@crystal/core";
import { collision, force, pose, vehicleState } from "@crystal/physics";
import { drive, recover } from "./driving.ts";
import {
  coast,
  cue,
  type Driver,
  driver,
  gateHalfWidth,
  gates,
  launchTime,
  type RaceInput,
  type RaceStep,
  race,
  racer,
  type Session,
  sectors,
  session,
  spawn,
} from "./field.ts";
import { courseLength, distanceToRoad, road, station } from "./road.ts";

export * from "./field.ts";

function reset(step: RaceStep, s: Session) {
  Object.assign(s, session(s.cars, s.rails), {
    hud: s.hud,
    camera: s.camera,
    assisted: s.assisted,
  });
  s.cars.forEach((id, index) => {
    const state = driver(index);
    step.world.set(id, racer, state);
    step.events.emit(force, { id, type: "teleport", ...spawn(state.distance, state.lane) });
  });
}
function controls(step: RaceStep, s: Session) {
  for (const action of step.inputs) {
    switch (action.type) {
      case "restart":
        reset(step, s);
        break;
      case "drive":
        s.control = action;
        break;
      case "recover": {
        if (s.phase !== "race") break;
        const id = s.cars[0];
        recover(step, id, step.world.require(id, racer));
        break;
      }
      case "camera":
        s.camera = (s.camera + 1) % 4;
        s.look = [0, 0];
        break;
      case "look":
        s.look = [action.yaw, action.pitch];
        break;
      case "hud":
        s.hud = !s.hud;
        break;
      case "assist":
        s.assisted = !s.assisted;
        break;
    }
    if (s.phase === "showcase" && (action.type === "launch" || s.control.gas > 0.05)) {
      s.phase = "countdown";
      s.clock = 0;
      s.look = [0, 0];
      step.events.emit(cue, "count");
    }
  }
}

function simulate(step: RaceStep) {
  const s = step.world.singleton(race);
  controls(step, s);
  const previous = Math.floor(s.clock);
  s.clock += step.dt;
  if (s.phase === "countdown") {
    const elapsed = Math.floor(s.clock + 1e-6);
    if (elapsed >= launchTime) {
      s.phase = "race";
      s.clock = 0;
      step.events.emit(cue, "start");
    } else if (elapsed > previous && Math.floor(s.clock - step.dt + 1e-6) < elapsed)
      step.events.emit(cue, "count");
  }
  const drivers = s.cars.map((id) => step.world.require(id, racer));
  s.cars.forEach((id, index) => {
    const r = drivers[index];
    if (!r.done && r.immobile > 2.1) recover(step, id, r);
    else drive(step, id, s, r, drivers);
  });
}

function crossing(line: number, previous: number, d: number) {
  return Math.min(1, Math.max(0, (line - previous) / Math.max(0.000001, d - previous)));
}

function milestone(step: RaceStep, s: Session, player: Driver, previous: number) {
  const d = player.distance;
  const split = sectors[s.splits.length];
  if (d >= split) {
    const partial = crossing(split, previous, d);
    s.splits.push(s.elapsed + step.dt * partial);
    step.events.emit(cue, "split");
  }
  const index = player.lastGate + 1;
  if (index >= gates.length || d < gates[index][0]) return;
  player.lastGate = index;
  const hit = Math.abs(player.lane - gates[index][1]) <= gateHalfWidth;
  s.flash = 1;
  if (hit) {
    player.charge = Math.min(1, player.charge + 0.34);
    player.gates++;
    player.chain++;
    s.highlight = player.chain > 1 ? `CHAIN ×${player.chain}` : "CHARGED";
    step.events.emit(cue, "charge");
  } else {
    player.chain = 0;
    s.highlight = "MISSED";
  }
}

function readDriver(step: RaceStep, id: number, s: Session) {
  const p = step.world.require(id, pose),
    r = step.world.require(id, racer);
  const telemetry = step.world.require(id, vehicleState);
  const [x, y, z, w] = p.rotation;
  const previous = r.distance;
  const distance = station(p.position, previous);
  const lane = distanceToRoad(p.position, distance);
  const center = road(distance);
  const height = p.position[1] - center.y - center.bank * lane;
  // Do not award a split for a discontinuous pose or progress outside the guard rails.
  if (
    !r.done &&
    (Math.abs(distance - previous) > 3 || Math.abs(lane) > 8.5 || height < -0.2 || height > 4)
  ) {
    r.immobile = 3;
    return r;
  }
  r.distance = distance;
  r.speed = telemetry.speed;
  r.peak = Math.max(r.speed, r.peak);
  r.lane = lane;
  r.heading = Math.atan2(2 * (x * z + y * w), 1 - 2 * (x * x + y * y));
  if (s.phase === "race" || s.phase === "finish") {
    if (r.index === 0 && !r.done) milestone(step, s, r, previous);
    if (r.distance >= courseLength && !r.done) {
      const t = crossing(courseLength, previous, r.distance);
      r.done = s.elapsed + s.summary + step.dt * t + r.penalty;
    }
    const wrongWay = Math.cos(r.heading - center.yaw) < 0.2;
    const stuck = r.speed < 1 && (r.index !== 0 || (s.control.gas > 0.5 && !s.control.brake));
    r.immobile = wrongWay || stuck ? r.immobile + step.dt : 0;
  }
  return r;
}

function standings(step: RaceStep) {
  const s = step.world.singleton(race);
  s.flash = Math.max(0, s.flash - step.dt);
  s.crash = Math.max(0, s.crash - step.dt * 2);

  const drivers = s.cars.map((id) => readDriver(step, id, s));
  const player = drivers[0],
    place = player.place;
  drivers.sort((a, b) =>
    a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.distance - a.distance,
  );
  drivers.forEach((r, index) => {
    r.place = index + 1;
  });
  if (s.phase === "finish") s.summary += step.dt;
  if (s.phase !== "race") return;
  s.elapsed += step.dt;
  if (player.place < place) step.events.emit(cue, "pass");
  if (step.events.read(collision).some((c) => c.value.type === "begin")) {
    step.events.emit(cue, "bump");
    s.crash = 1;
  }
  if (player.done) {
    s.phase = "finish";
    const finish = s.splits.at(-1) ?? s.elapsed;
    s.summary = s.elapsed - finish;
    s.elapsed = finish;
    s.clock = 0;
    step.events.emit(cue, "finish");
    s.control = coast;
  }
}

export const driving: Plugin<RaceInput> = {
  name: "saltline.race",
  requires: ["physics"],
  systems: [
    { phase: "update", run: simulate },
    { phase: "late", run: standings },
  ],
};
