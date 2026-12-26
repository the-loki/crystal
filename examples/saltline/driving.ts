import { force, type Pose, pose, type VehicleState, vehicleState } from "@crystal/physics";
import {
  cue,
  type Driver,
  liveries,
  mass,
  type RaceStep,
  race,
  racer,
  type Session,
  spawn,
  steering,
} from "./field.ts";
import { halfWidth, road, trackPosition } from "./road.ts";

export function clamp(n: number, low = -1, high = 1) {
  return Math.max(low, Math.min(high, n));
}

export function recover(step: RaceStep, id: number, r: Driver) {
  const d = Math.max(0, r.distance - 5);
  const session = step.world.singleton(race);
  const lanes = [0, 3.8, -3.8];
  const taken = session.cars
    .filter((other) => other !== id)
    .map((other) => step.world.require(other, racer))
    .filter((other) => Math.abs(other.distance - d) < 5);
  const lane = lanes.find((x) => taken.every((c) => Math.abs(c.lane - x) > 2.3)) ?? 0;
  step.events.emit(force, { type: "teleport", id, ...spawn(d, lane) });
  r.recoveries++;
  r.penalty += 1.5;
  r.speed = 0;
  r.immobile = 0;
  r.lane = r.goal = lane;
  r.distance = d;
  r.heading = road(d).yaw;
  r.boost = 0;
  if (r.index === 0) step.events.emit(cue, "recover");
}

function cornerLimit(r: Driver) {
  let cap = liveries[r.index].top + (r.boost > 0.12 ? (r.index === 0 ? 12 : 5) : 0);
  for (let i = 0; i <= 7; i++) {
    const range = i * 13;
    const bend = Math.max(Math.abs(road(r.distance + range).bend), 0.0001);
    const corner = (r.index === 0 ? 13.5 : 12.5) / bend;
    cap = Math.min(cap, Math.sqrt(corner + range * 12));
  }
  return cap;
}

function assist(r: Driver, body: Pose, car: VehicleState) {
  const speed = Math.max(0, r.speed);
  const look = clamp(5 + speed * 0.304, 6, 26);
  const [x, , z] = trackPosition(r.distance + look, r.goal);
  const bearing = Math.atan2(x - body.position[0], z - body.position[2]);
  const slip =
    speed > 6 ? clamp(Math.atan2(car.velocity[0], car.velocity[2]) - r.heading, -0.24, 0.24) : 0;
  const desired = Math.atan2(5.6 * Math.sin(bearing - r.heading + 0.15 * slip), look);
  return clamp((-desired * (1 + (speed / steering.steerFade) ** 2)) / steering.steer);
}

function slipstream(r: Driver, others: Driver[]) {
  let draft = 0;
  for (const rival of others) {
    const lead = rival.distance - r.distance;
    if (lead > 4.5 && lead < 40)
      draft = Math.max(draft, (1 - lead / 40) * clamp(1 - Math.abs(r.lane - rival.lane) / 2.6, 0));
  }
  return draft * clamp(r.speed / 26, 0);
}

function input(step: RaceStep, session: Session, r: Driver, others: Driver[], car: VehicleState) {
  const { control, assisted } = session;
  if (control.brake > 0) r.goal = r.lane;
  const dx = step.dt * clamp(r.speed * 0.38, 1.5, 7.3);
  r.goal = assisted
    ? clamp(r.goal + dx * control.left, -halfWidth + 1.22, halfWidth - 1.22)
    : r.lane;
  r.draft = slipstream(r, others);
  r.drift = Math.abs(car.wheels[2].slip);
  const boost =
    control.boost &&
    r.charge > (r.boost > 0.25 ? 0 : 0.09) &&
    car.grounded >= 2 &&
    r.speed > 5 &&
    !control.brake;
  if (boost && r.boost === 0) step.events.emit(cue, "nitro");
  r.boost = control.brake > 0 ? 0 : clamp(r.boost + step.dt * (boost ? 6 : -4), 0);
  const refill = r.draft * 0.16 + clamp((r.drift - 0.06) * 1.5, 0, 0.1);
  r.charge = clamp(r.charge + step.dt * (boost ? -0.19 : refill), 0);
}

const plans = [
  [],
  [[1180, 1290]],
  [[164, 226]],
  [
    [150, 258],
    [423, 532],
    [872, 966],
    [1410, 1518],
  ],
  [
    [48, 128],
    [156, 215],
    [375, 480],
    [562, 705],
    [744, 847],
    [1470, 1578],
  ],
] as const;

// Rivals line up wide before a corner, clip the inside, then open up on exit.
// Leave a passing lane if the cars are already side by side.
function opponent(dt: number, r: Driver, others: Driver[]) {
  const d = r.distance;
  const base = liveries[r.index].grid[1];
  const side = Math.sign(base);
  const entry = road(d + 112).bend,
    apex = road(d + 14).bend;
  let lane =
    base + clamp((apex - entry * 0.8) * 255) * 1.25 + 0.48 * Math.sin(d * 0.034 + r.index * 3);
  let headway = 60,
    traffic = 0;
  for (const car of others) {
    if (car === r) continue;
    const lead = car.distance - d;
    if (lead <= 0 || lead > headway || Math.abs(car.lane - r.lane) > 2.7) continue;
    headway = lead;
    traffic = car.speed;
  }
  r.passing = headway < 30 && r.speed >= traffic - 1;
  if (r.passing && headway > 8) lane = side * 5.95;
  const player = others[0];
  const gap = Math.abs(player.distance - d);
  if (gap < 45) {
    const offset = r.lane - player.lane;
    let keep = Math.abs(offset) > 0.5 ? Math.sign(offset) : side;
    if (gap > 16 && (player.lane * keep > 2.38 || Math.abs(player.lane) < 1))
      keep = player.lane * side > 2.38 ? -side : side;
    const margin = player.lane + keep * 3.48;
    if (keep * (lane - margin) < 0) lane = margin;
  }
  r.goal += clamp(lane - r.goal, -dt * 3.2, dt * 3.2);
  r.goal = clamp(r.goal, -5.95, 5.95);
  const push = plans[r.index].some(([start, end]) => d >= start && d < end);
  r.boost = clamp(r.boost + dt * (push ? 2 : -3), 0);
  return headway < 14 ? Math.max(0, traffic + headway - 10) : 80;
}

export function drive(step: RaceStep, id: number, session: Session, r: Driver, others: Driver[]) {
  const { dt, events, world } = step;
  const body = world.require(id, pose),
    car = world.get(id, vehicleState);
  const waiting = session.phase === "showcase" || session.phase === "countdown";
  if (!car || waiting) {
    events.emit(force, { type: "drive", id, throttle: 0, steer: 0, brake: 1 });
    return;
  }
  const player = r.index === 0 && !r.done;
  const manual = player && !session.assisted;
  let headway = 80;
  if (player) input(step, session, r, others, car);
  else if (!r.done) headway = opponent(dt, r, others);
  else {
    r.goal = liveries[r.index].grid[1];
    r.boost = 0;
  }
  const cap = manual ? 66 : Math.min(headway, cornerLimit(r));
  const slowing = !!r.done;
  const demand = player ? session.control.gas * (1 - session.control.brake) : 1;
  const throttle = slowing ? 0 : demand * clamp((cap - r.speed) * 0.7, 0);
  r.brake = slowing
    ? 0.54
    : Math.max(player ? session.control.brake : 0, clamp((r.speed - cap - 1) * 0.13, 0));
  r.steer = manual ? -session.control.left : assist(r, body, car);
  const handbrake = player && session.control.handbrake ? 0.66 : 0;
  events.emit(force, { type: "drive", id, throttle, steer: r.steer, brake: r.brake, handbrake });
  const thrust = (r.boost * 9.2 + r.draft * 1.8) * clamp((cap - r.speed) * 0.26, 0);
  const push =
    player && session.control.brake > 0
      ? -4.9 * session.control.brake * clamp(r.speed / 10, 0)
      : thrust;
  const downforce = car.grounded > 0 ? Math.min(7, r.speed * r.speed * 0.002) : 0;
  const scale = dt * mass;
  if (push || downforce)
    events.emit(force, {
      type: "impulse",
      id,
      impulse: [
        Math.sin(r.heading) * push * scale,
        -downforce * scale,
        Math.cos(r.heading) * push * scale,
      ],
    });
}
