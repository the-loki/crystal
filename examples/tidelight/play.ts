import { overlaps, type Point } from "@crystal/2d";
import { component, event, type Step, type System, type World } from "@crystal/engine";

export const arena = { width: 1080, height: 600 };
export type Input =
  ({ type: "swim" | "aim" } & Point) | { type: "dash" } | { type: "pause" } | { type: "restart" };

interface Diver extends Point {
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  following: boolean;
  cooldown: number;
  dash: number;
  shield: number;
  headingX: number;
  headingY: number;
}
interface Progress {
  mode: "swimming" | "paused" | "lost" | "won";
  total: number;
  entered: number;
  stage: number;
  hearts: number;
  collected: number;
  time: number;
}
interface Burst extends Point {
  kind: "shell" | "dash" | "hit";
  age: number;
}
interface Jelly extends Point {
  slot: number;
}
const jelly = component<Jelly>("jellyfish");
export const hit = event<Point>("otter.stung");
const player = component<Diver>("otter");
const diveState = component<Progress>("dive");
const shell = component<Point>("starShell");
const burst = component<Burst>("sparkles");
export const collected = event<Point>("shell.collected");
export const dashed = event<Point>("otter.dashed");

function spawn(): Diver {
  return {
    x: 216,
    y: 292,
    vx: 0,
    vy: 0,
    ax: 0,
    ay: 0,
    following: false,
    dash: 0,
    shield: 0,
    cooldown: 0,
    headingX: 1,
    headingY: 0,
  };
}
function fresh(): Progress {
  return { stage: 1, hearts: 3, collected: 0, total: 0, entered: 0, time: 0, mode: "swimming" };
}

export const reefs = [
  {
    name: "珊瑚浅湾",
    shells: [
      [355, 140],
      [495, 400],
      [723, 115],
      [900, 310],
      [242, 477],
    ],
  },
  {
    name: "月影回廊",
    shells: [
      [90, 103],
      [380, 495],
      [540, 252],
      [750, 435],
      [924, 175],
      [1015, 528],
    ],
  },
  {
    name: "星河深渊",
    shells: [
      [74, 412],
      [360, 120],
      [468, 481],
      [585, 201],
      [775, 98],
      [946, 350],
      [754, 538],
    ],
  },
];
function patrol(slot: number, time: number, stage: number): Jelly {
  const [x, y, w, h] = [
    [580, 205, 80, 90],
    [782, 424, 120, 60],
    [238, 176, 82, 82],
    [920, 185, 75, 145],
  ][slot];
  const t = time * (0.67 + stage * 0.25) + slot * 1.8;
  return { x: x + w * Math.sin(t), y: y + h * Math.cos(t * 0.82), slot };
}

function control({ world, inputs, events }: Step<Input>, reset: () => void) {
  const p = world.singleton(player);
  const level = world.singleton(diveState);
  const lastReset = inputs.findLastIndex((input) => input.type === "restart");
  if (lastReset >= 0) reset();
  for (let i = lastReset + 1; i < inputs.length; i++) {
    const input = inputs[i];
    if (input.type === "restart") continue;
    if (level.mode === "lost" || level.mode === "won") continue;
    if (input.type === "pause") {
      level.mode = level.mode === "swimming" ? "paused" : "swimming";
      continue;
    }
    if (level.mode !== "swimming" && input.type !== "swim") continue;
    if (input.type === "dash") {
      if (p.cooldown > 0) continue;
      const dx = p.following ? p.ax - p.x : p.ax;
      const dy = p.following ? p.ay - p.y : p.ay;
      const magnitude = Math.hypot(dx, dy);
      p.vx = 780 * (magnitude > 0.02 ? dx / magnitude : p.headingX);
      p.vy = 780 * (magnitude > 0.02 ? dy / magnitude : p.headingY);
      p.shield = Math.max(p.shield, 0.4);
      p.cooldown = 1.25;
      p.dash = 0.17;
      events.emit(dashed, { x: p.x, y: p.y });
      continue;
    }
    p.following = input.type === "aim";
    p.ax = input.x;
    p.ay = input.y;
  }
}

function move({ dt, world }: Step<Input>) {
  const p = world.singleton(player);
  const level = world.singleton(diveState);
  if (level.mode !== "swimming") return;
  level.time += dt;
  p.cooldown = Math.max(0, p.cooldown - dt);
  p.shield = Math.max(0, p.shield - dt);
  if (p.dash > 0) p.dash = Math.max(0, p.dash - dt);
  else {
    const dx = p.following ? p.ax - p.x : p.ax;
    const dy = p.following ? p.ay - p.y : p.ay;
    const amount = 235 / Math.max(p.following ? 32 : 1, Math.hypot(dx, dy));
    const ease = 1 - Math.exp(-dt * 13);
    p.vx += (amount * dx - p.vx) * ease;
    p.vy += (amount * dy - p.vy) * ease;
  }
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 8) {
    p.headingX = p.vx / speed;
    p.headingY = p.vy / speed;
  }
  p.x = Math.min(arena.width, Math.max(0, p.x + p.vx * dt));
  p.y = Math.min(arena.height, Math.max(0, p.y + p.vy * dt));
}

export function dive(world: World) {
  world.set(world.create(), player, spawn());
  world.set(world.create(), diveState, fresh());
  const shells = world.query(shell);
  const bursts = world.query(burst);
  const hazards = world.query(jelly);
  function reset(stage = 1) {
    for (const group of [shells, bursts, hazards]) {
      group.each((id) => {
        world.defer(() => world.destroy(id));
      });
    }
    const diver = world.singleton(player);
    const movement = stage > 1 && !diver.following ? { ax: diver.ax, ay: diver.ay } : {};
    Object.assign(diver, spawn(), movement);
    const level = world.singleton(diveState);
    if (stage === 1) Object.assign(level, fresh());
    else {
      Object.assign(level, {
        stage,
        collected: 0,
        entered: level.time,
        hearts: Math.min(3, level.hearts + 1),
      });
      diver.shield = 1.2;
    }
    for (const [x, y] of reefs[stage - 1].shells) {
      world.set(world.create(), shell, { x, y });
    }
    for (let i = 0; i < stage + 1; i++) world.set(world.create(), jelly, patrol(i, 0, stage));
  }
  reset();

  function collect({ events }: Step<Input>) {
    const level = world.singleton(diveState);
    if (level.mode !== "swimming") return;
    const diver = world.singleton(player);
    const collider = { x: diver.x, y: diver.y, radius: 29 };
    hazards.each((_, target) => {
      Object.assign(target, patrol(target.slot, level.time - level.entered, level.stage));
      if (diver.shield > 0 || !overlaps(collider, { ...target, radius: 28 })) return;
      diver.shield = 1.6;
      events.emit(hit, { x: diver.x, y: diver.y });
    });
    shells.each((id, point) => {
      if (!overlaps(collider, { ...point, radius: 24 })) return;
      events.emit(collected, point);
      world.defer(() => world.destroy(id));
    });
  }
  function effects({ events, dt }: Step<Input>) {
    const level = world.singleton(diveState);
    if (level.mode !== "swimming") return;
    bursts.each((id, fx) => {
      fx.age += dt;
      if (fx.age > 0.75) world.defer(() => world.destroy(id));
    });
    for (const { value } of events.read(hit)) {
      if (--level.hearts === 0) level.mode = "lost";
      world.set(world.create(), burst, { ...value, kind: "hit", age: 0 });
    }
    for (const { value } of events.read(dashed)) {
      world.set(world.create(), burst, { ...value, kind: "dash", age: 0 });
    }
    for (const { value } of events.read(collected)) {
      level.collected++;
      level.total++;
      world.set(world.create(), burst, { ...value, kind: "shell", age: 0 });
    }
    if (!shells.size && level.mode === "swimming") {
      if (level.stage === reefs.length) level.mode = "won";
      else reset(level.stage + 1);
    }
  }

  function status() {
    const targets: Point[] = [];
    const particles: Burst[] = [];
    const threats: Jelly[] = [];
    hazards.each((_, j) => {
      threats.push({ ...j });
    });
    shells.each((_, point) => {
      targets.push({ ...point });
    });
    bursts.each((_, fx) => {
      particles.push({ ...fx });
    });
    return {
      ...world.singleton(diveState),
      player: { ...world.singleton(player) },
      shells: targets,
      bursts: particles,
      hazards: threats,
    };
  }
  const systems: System<Input>[] = [
    { phase: "input", run: (step) => control(step, reset) },
    { phase: "update", run: move },
    { phase: "physics", run: collect },
    { phase: "late", run: effects },
  ];
  return { name: "tidelight", systems, status };
}
export type Snapshot = ReturnType<ReturnType<typeof dive>["status"]>;
