import type { Sound } from "@crystal/audio";
import { force, type VehicleState, vehicleState } from "@crystal/physics";
import { cue, type Driver, type RaceStep, race, racer, type Session } from "../field.ts";
import { bridge, road } from "../road.ts";

export type Layer =
  | "idle"
  | "rpm"
  | "jet"
  | "rubber"
  | "surf"
  | "wind"
  | "road"
  | "score"
  | "drums"
  | `rival${number}`;
type Loop = (name: Layer, volume: number, rate?: number, pan?: number) => void;
type Play = (request: Sound) => void;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

function power(step: RaceStep, s: Session) {
  if (s.phase === "countdown")
    return s.control.gas * (0.33 + 0.25 * Math.sin(2 * Math.PI * (s.clock - 0.15)));
  if (s.phase !== "race") return 0;
  for (const { value } of step.events.read(force))
    if (value.type === "drive" && value.id === s.cars[0]) return clamp(value.throttle);
  return clamp(s.control.gas - s.control.brake);
}

function motor(
  loop: Loop,
  s: Session,
  car: VehicleState,
  driver: Driver,
  gas: number,
  cut: number,
) {
  const rev = s.phase === "showcase" ? 1000 : s.phase === "countdown" ? 1000 + gas * 3900 : car.rpm;
  const rpm = Math.max(750, Math.min(8000, rev));
  const band = clamp((rpm - 1450) / 1350);
  const rolling = s.phase === "race";
  const boost = rolling ? driver.boost : 0;
  const output = (0.26 + gas * 0.175 + boost * 0.035) * cut * (s.phase === "finish" ? 0.56 : 1);
  // Equal-power handoff between two full 720° firing patterns.
  loop("idle", output * Math.sqrt(1 - band), rpm / 1200);
  loop("rpm", output * Math.sqrt(band), rpm / 4200);
  loop("jet", boost * 0.167 + gas * 0.038 * band, 0.6 + rpm / 7400 + boost * 0.28);
}

function roadNoise(loop: Loop, s: Session, car: VehicleState, r: Driver) {
  const moving = s.phase === "race" || s.phase === "finish";
  const speed = moving ? Math.abs(r.speed) : 0;
  const pace = clamp(speed / 63);
  const wheels = car.grounded > 0 ? pace : 0;
  let spin = 0;
  for (const w of car.wheels)
    if (w.contact) spin = Math.max(spin, Math.abs(w.angularVelocity * 0.35 - r.speed));
  const handbrake = s.control.handbrake ? 0.88 : 0;
  const slip = clamp(Math.max(handbrake, (r.drift - 0.038) * 6.2, (spin - 8) * 0.041));
  const rubber = wheels > 0 ? slip * clamp(speed / 10) : 0;
  const deck = r.distance >= bridge[0] && r.distance < bridge[1];
  loop("rubber", 0.221 * rubber, 0.85 + 0.22 * rubber + 0.15 * pace);
  loop("road", wheels * (deck ? 0.158 : 0.118), 0.44 + pace * 0.87);
  loop("wind", 0.02 + pace * pace * (0.16 - 0.057 * r.draft), 0.73 + pace * 0.39);
  loop("surf", (0.04 + 0.045 * clamp(1 - road(r.distance).y / 50)) * (1 - 0.8 * pace));
}

function rivals(loop: Loop, step: RaceStep, s: Session, player: Driver) {
  for (let i = 1; i < s.cars.length; i++) {
    const id = s.cars[i],
      r = step.world.require(id, racer);
    const rpm = step.world.get(id, vehicleState)?.rpm ?? 1000;
    const dx = r.lane - player.lane,
      dz = r.distance - player.distance;
    const d = Math.hypot(dx, dz, 2.5);
    // Positive lane offsets lie to the driver's left.
    const pan = -dx / Math.hypot(dx, dz * 0.42, 1.7);
    const receding = ((r.speed - player.speed) * dz) / d;
    const doppler = 343 / (343 + Math.max(-85, Math.min(85, receding)));
    const gain = s.phase === "race" ? (0.19 * clamp((49 - d) / 42)) / (1 + d * 0.077) : 0;
    const ratio = Math.min(3, Math.max(0.2, rpm / 4200)) * (0.84 + i * 0.053) * doppler;
    loop(`rival${i}`, gain, ratio, pan);
  }
}

function passPan(step: RaceStep, s: Session, player: Driver) {
  let lane = 0,
    gap = Infinity;
  for (const id of s.cars) {
    const other = step.world.require(id, racer);
    const dz = Math.abs(player.distance - other.distance);
    if (other !== player && dz < gap) {
      gap = dz;
      lane = other.lane - player.lane;
    }
  }
  return -Math.sign(lane) * 0.72;
}

const effects = {
  count: 0.31,
  start: 0.31,
  charge: 0.32,
  nitro: 0.42,
  recover: 0.3,
  split: 0.22,
  finish: 0.4,
};

function feedback() {
  let bump = -1,
    pass = -1;
  return (step: RaceStep, s: Session, r: Driver, play: Play) => {
    const cues = step.events.read(cue);
    const now = step.tick * step.dt;
    for (const { value: clip } of cues) {
      if (clip === "split" && cues.some((x) => x.value === "finish")) continue;
      if (clip === "bump") {
        if (now - bump < 0.25) continue;
        const secondary = now - bump < 0.85;
        bump = now;
        play({
          clip,
          volume: (secondary ? 0.52 : 1) * (0.19 + 0.37 * clamp(Math.abs(r.speed) / 50)),
          rate: 0.84 + 0.1 * Math.sin(now * 9),
          priority: 150,
        });
      } else if (clip === "pass") {
        if (now - pass < 0.22) continue;
        pass = now;
        play({
          clip,
          volume: 0.45,
          pan: passPan(step, s, r),
          rate: 0.84 + clamp(r.speed / 55) * 0.3,
          priority: 100,
        });
      } else {
        const rate =
          clip === "charge" ? 2 ** ((Math.min(5, Math.max(0, r.chain - 1)) * 2) / 12) : 1;
        play({ clip, volume: effects[clip], rate, priority: 175 });
      }
    }
  };
}

export function createDirector() {
  const signal = feedback();
  let gear = 0,
    shift = -1,
    gas = 0,
    lift = -1;
  return (step: RaceStep, play: Play, loop: Loop) => {
    const s = step.world.singleton(race);
    const player = step.world.require(s.cars[0], racer);
    const car = step.world.get(s.cars[0], vehicleState);
    const now = (step.tick - 1) * step.dt;
    signal(step, s, player, play);
    if (!car) return;
    if (s.phase !== "race") {
      gear = 0;
      shift = lift = -1;
    }
    if (s.phase === "race" && car.gear > 0) {
      if (gear > 0 && car.gear !== gear && now - shift > 0.14) {
        play({ clip: "shift", volume: 0.48, rate: car.gear > gear ? 1 : 0.82, priority: 165 });
        shift = now;
      }
      gear = car.gear;
    }
    // Keep short impacts on their exact tick, but only sample continuous
    // controls at about 30 Hz. The mixer interpolates between these points.
    if ((step.tick - 1) % Math.max(1, Math.round(1 / (step.dt * 30)))) return;
    const throttle = power(step, s);
    if (
      s.phase === "race" &&
      gas > 0.58 &&
      throttle < 0.12 &&
      car.rpm > 3400 &&
      now - lift > 0.65
    ) {
      play({ clip: "lift", volume: 0.25, rate: car.rpm / 4400, priority: 110 });
      lift = now;
    }
    gas = throttle;
    motor(loop, s, car, player, gas, 0.18 + 0.82 * clamp((now - shift) / 0.2));
    roadNoise(loop, s, car, player);
    rivals(loop, step, s, player);
    loop("score", s.phase === "race" ? 0.214 : 0.27);
    loop("drums", s.phase === "race" ? 0.27 : s.phase === "finish" ? 0.2 : 0.088);
  };
}
