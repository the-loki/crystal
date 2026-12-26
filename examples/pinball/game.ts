import { burst } from "@crystal/effects";
import { component, event, type Plugin, type Step, type World } from "@crystal/engine";
import { collision, force, pose, type Vec3 } from "@crystal/physics";
import { ball, batPose, flipper, hz, start, target } from "./table.ts";

export const keys = ["launch", "left", "right", "restart"] as const;
export type Input = { key: (typeof keys)[number]; down: boolean };
export const goal = 5000;
export type Phase = "ready" | "playing" | "won" | "lost";
export interface Round {
  phase: Phase;
  score: number;
  returned: boolean;
  balls: number;
  holding: boolean;
  power: number;
  boost: Vec3;
}
const fresh = (): Round => ({
  phase: "ready",
  score: 0,
  returned: false,
  balls: 3,
  holding: false,
  power: 0,
  boost: [0, 0, 0],
});
export const round = component<Round>("pinball.round");
export const sound = event<
  "launch" | "flipper" | "drum" | "sling" | "gate" | "lantern" | "win" | "drain"
>("pinball.sound");
type Tick = Step<Input>;

export function status(world: World) {
  const { phase, score, returned, balls, power } = world.singleton(round);
  const { id } = world.singleton(ball);
  const point = world.get(id, pose);
  if (!point) throw Error("Missing ball pose");
  const bats = { left: 0, right: 0 };
  world.query(flipper).each((_, bat) => {
    bats[bat.side === -1 ? "left" : "right"] = bat.raised;
  });
  let drums = 0;
  world.query(target).each((_, pad) => {
    if (pad.kind === "drum" && pad.lit) drums++;
  });
  return { phase, score, returned, balls, power, goal, ball: point.position, bats, drums };
}

function reset(world: World, state: Round) {
  Object.assign(state, fresh());
  world.query(target).each((_, pad) => {
    pad.hit = -hz;
    pad.lit = false;
  });
  world.query(flipper).each((_, bat) => {
    bat.pressed = false;
    bat.pulse = 0;
    bat.touching = false;
  });
}

function input(step: Tick) {
  const { world, inputs, events } = step;
  const state = world.singleton(round);
  for (const { key, down } of inputs) {
    if (
      down &&
      (key === "restart" || (key === "launch" && (state.phase === "won" || state.phase === "lost")))
    ) {
      reset(world, state);
      continue;
    }
    if (key === "launch" && state.phase === "ready") {
      if (state.holding && !down) {
        const { id } = world.singleton(ball);
        events.emit(force, { id, type: "teleport", position: start });
        events.emit(force, { id, type: "velocity", velocity: [0, 29 + 10 * state.power, 0] });
        events.emit(sound, "launch");
        state.phase = "playing";
        state.power = 0;
      }
      state.holding = down;
    }
    if (key === "left" || key === "right") {
      world.query(flipper).each((_, bat) => {
        if (bat.side !== (key === "left" ? -1 : 1)) return;
        if (!bat.pressed && down) events.emit(sound, "flipper");
        if (down) bat.pulse = 6;
        bat.pressed = down;
      });
    }
  }
}

function move({ world, events, dt }: Tick) {
  const state = world.singleton(round);
  const marble = world.singleton(ball);
  const { id } = marble;
  if (state.holding) state.power = Math.min(1, state.power + dt * 1.25);
  const previous = world.get(id, pose)?.position;
  if (previous && state.phase === "playing") {
    marble.previousY = previous[1];
    events.emit(burst, {
      count: 1,
      life: 0.097,
      origin: previous,
      size: 17,
      endSize: 1.2,
      opacity: 0.55,
      color: [0.14, 0.77, 1],
    });
  }
  if (state.phase !== "playing") {
    events.emit(force, { type: "teleport", id, position: start });
  } else if (state.boost.some((v) => v !== 0)) {
    events.emit(force, { type: "impulse", id, impulse: state.boost });
    state.boost = [0, 0, 0];
  }
  world.query(flipper).each((batID, bat) => {
    const next = Math.min(
      1,
      Math.max(0, bat.raised + dt * (bat.pressed || bat.pulse > 0 ? 10 : -7.5)),
    );
    if (bat.pulse > 0) bat.pulse--;
    bat.rising = next > bat.raised;
    if (next === bat.raised) return;
    bat.raised = next;
    events.emit(force, { type: "move", id: batID, ...batPose(bat.side, next) });
  });
}

function award(step: Tick, other: number, position: Vec3) {
  const { world, events, tick } = step;
  const pad = world.get(other, target);
  const origin = world.get(other, pose)?.position;
  if (!pad || !origin || tick - pad.hit < hz / 7) return;
  const state = world.singleton(round);
  pad.hit = tick;
  pad.lit = true;
  const kind = pad.kind;
  pad.points = { drum: 150, sling: 50, gate: 100, lantern: 75 }[kind];
  if (kind === "drum") {
    if (status(world).drums === 3) {
      pad.points += 900;
      world.query(target).each((_, p) => {
        if (p.kind === "drum") p.lit = false;
      });
    }
    const dx = position[0] - origin[0],
      dy = position[1] - origin[1];
    const gain = 6 / Math.max(0.1, Math.hypot(dx, dy));
    state.boost = [dx * gain, dy * gain, 0];
  }
  if (kind === "sling") state.boost = [-pad.index * 7, 6, 0];
  state.score += pad.points;
  events.emit(sound, kind);
  events.emit(burst, {
    count: kind === "drum" ? 26 : 14,
    life: 0.44,
    origin: position,
    velocity: [0, 1, 1],
    spread: [5, 5, 2],
    gravity: [0, -7, 0],
    size: 17,
    endSize: 1,
    color: [1, 0.64, 0.12],
  });
}

function contacts(step: Tick) {
  const { world, events } = step;
  const state = world.singleton(round);
  if (state.phase !== "playing") return;
  const { id, previousY } = world.singleton(ball);
  const position = world.get(id, pose)?.position;
  if (!position) return;
  for (const {
    value: { a, b, type },
  } of events.read(collision)) {
    if (a !== id && b !== id) continue;
    const other = a === id ? b : a;
    const bat = world.get(other, flipper);
    if (bat) bat.touching = type === "begin";
    else if (type === "begin") award(step, other, position);
  }
  if (!state.returned && position[1] > previousY) {
    world.query(flipper).each((_, bat) => {
      if (bat.touching && bat.rising) state.returned = true;
    });
  }
  if (state.score >= goal && state.returned) {
    for (const x of [-4, 4]) {
      events.emit(burst, {
        count: 84,
        life: 1.5,
        origin: [x, 2, 1],
        velocity: [0, 5, 0],
        spread: [7, 7, 4],
        gravity: [0, -12, 0],
        color: [1, 0.56, 0.15],
        size: 22,
        endSize: 3,
      });
    }
    state.phase = "won";
    events.emit(sound, "win");
  } else if (position[1] < -8.8) {
    state.balls--;
    state.phase = state.balls ? "ready" : "lost";
    state.boost = [0, 0, 0];
    events.emit(sound, "drain");
  }
}

export function gameRules(world: World): Plugin<Input> {
  world.set(world.create(), round, fresh());
  return {
    name: "pinball",
    requires: ["physics"],
    systems: [
      { phase: "input", run: input },
      { phase: "update", run: move },
      { phase: "late", run: contacts },
    ],
  };
}
