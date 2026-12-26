import { transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { collision, type Pose, pose, vehicleState } from "@crystal/physics";
import { cue, type Driver, gates, type RaceStep, race, racer } from "../field.ts";
import { road, trackPosition } from "../road.ts";
import type { Layers } from "./layers.ts";

type Rng = () => number;
const lime: Vec3 = [0.59, 1, 0.007];
const confetti: Vec3[] = [
  lime,
  [1, 0.219, 0.019],
  [0.029, 0.722, 1],
  [0.989, 0.494, 0.032],
  [0.684, 0.075, 0.976],
  [1, 0.947, 0.741],
];
function charge(fx: Layers, player: Driver, random: Rng) {
  const [d, lane] = gates[player.lastGate];
  const { yaw, grade } = road(d);
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const speed = player.speed * 0.687;
  fx.waves.pool.emit(
    {
      origin: trackPosition(d, lane, 1.484),
      velocity: [speed * s, grade * speed, speed * c],
      life: 0.286,
      size: 4.147,
      endSize: 8.812,
      color: lime,
    },
    1,
  );
  for (let i = 0; i < 98; i++) {
    const angle = i * 2.39996;
    const radius = 0.7 + random() * 0.34;
    const offset = 1.88 * radius * Math.cos(angle);
    const advance = (0.769 + random() * 0.416) * player.speed;
    const lateral = offset * (1.57 + random() * 1.97);
    fx.shards.pool.emit(
      {
        origin: trackPosition(d, lane + offset, 1.71 + 1.486 * radius * Math.sin(angle)),
        velocity: [
          s * advance + c * lateral,
          grade * advance + random() * 5.4 - 0.86,
          c * advance - s * lateral,
        ],
        gravity: [-s * 11, -12, -c * 11],
        life: 0.229 + random() * 0.342,
        size: 0.051 + random() * 0.122,
        endSize: 0.013,
        color: i % 5 ? lime : [0.93, 1, 0.31],
      },
      1,
    );
  }
}

// Contacts expose the two bodies. Project the other car onto the nearest face of our hull.
function hit(body: Pose, other: Pose, rail: number) {
  const frame = transform(body.position, body.rotation);
  const x = other.position[0] - body.position[0];
  const z = other.position[2] - body.position[2];
  const across = rail || x * frame[0] + z * frame[2];
  const along = rail ? 0.87 : x * frame[8] + z * frame[10];
  const ratio = Math.max(Math.abs(across) / 1.01, Math.abs(along) / 2.24, 0.001);
  return transformPoint(frame, [across / ratio, -0.426, along / ratio]);
}
function collisionSpray(fx: Layers, step: RaceStep, random: Rng) {
  const { world, events } = step;
  const s = world.singleton(race);
  const id = s.cars[0],
    player = world.require(id, racer);
  const body = world.require(id, pose);
  const velocity = world.require(id, vehicleState).velocity;
  for (const { value } of events.read(collision)) {
    if (value.type !== "begin" || (value.a !== id && value.b !== id)) continue;
    const other = value.a === id ? value.b : value.a;
    const rail = other === s.rails ? Math.sign(player.lane) : 0;
    const origin = hit(body, world.get(other, pose) ?? body, rail);
    const n = Math.min(89, fx.sparks.pool.capacity - fx.sparks.pool.inspect().alive);
    for (let i = 0; i < n; i++) {
      const fraction = 0.125 + random() * 0.608;
      fx.sparks.pool.emit(
        {
          origin,
          velocity: [
            velocity[0] * fraction + (random() - 0.5) * 11.8 - rail * 2,
            random() * 10.5 - 0.267,
            velocity[2] * fraction + (random() - 0.5) * 9,
          ],
          gravity: [0, -18, 0],
          life: 0.173 + random() * 0.456,
          size: 0.018 + random() ** 1.67 * 0.081,
          endSize: 0.004,
          color: [1, 0.157 + random() * 0.481, 0.013],
        },
        1,
      );
    }
  }
}

function finish(fx: Layers, player: Driver, random: Rng, count: number) {
  for (let i = 0; i < count; i++) {
    const d = player.distance + random() ** 1.36 * Math.max(14, player.speed * 0.395);
    const sign = i % 2 ? 1 : -1;
    const { yaw } = road(d);
    const tangent = (0.69 + random() * 0.325) * player.speed;
    const side = -sign * (0.32 + random() * 3.51);
    const origin = trackPosition(d, sign * (2.136 + 4.836 * random()), 1.023 + random() * 4.616);
    fx.paper.pool.emit(
      {
        origin,
        velocity: [
          Math.sin(yaw) * tangent + side * Math.cos(yaw),
          random() * 3.74 - 0.392,
          Math.cos(yaw) * tangent - side * Math.sin(yaw),
        ],
        gravity: [-0.71, -4.275, 0.41],
        life: 1.33 + random() * 1.41,
        size: 0.056 + random() * 0.087,
        color: confetti[Math.floor(random() * confetti.length)],
      },
      1,
    );
  }
}
export function bursts(fx: Layers, step: RaceStep, random: Rng) {
  const s = step.world.singleton(race);
  const player = step.world.require(s.cars[0], racer);
  for (const { value } of step.events.read(cue)) {
    if (value === "charge") charge(fx, player, random);
    if (value === "bump") collisionSpray(fx, step, random);
    if (value === "finish") finish(fx, player, random, 224);
  }
  if (s.phase === "finish" && s.summary > 0 && s.summary <= 1.92) {
    const cadence = (time: number) => Math.floor(time * 7.5);
    if (cadence(s.summary) > cadence(s.summary - step.dt)) finish(fx, player, random, 22);
  }
}

export function waves(fx: Layers) {
  fx.waves.pool.each((p) => {
    const angle = Math.atan2(p.vx, p.vz);
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const t = p.age / p.life;
    const span = p.startSize + (p.endSize - p.startSize) * t ** 0.743;
    const m = fx.waves.draw(p.color, (1 - t) ** 1.372);
    m[0] = span * c;
    m[2] = -span * s;
    m[4] = -s;
    m[5] = 0;
    m[6] = -c;
    m[8] = 0;
    m[9] = -span * 0.824;
    m[10] = 0;
    m[12] = p.x;
    m[13] = p.y;
    m[14] = p.z;
  });
}

export function papers(fx: Layers) {
  fx.paper.pool.each((p) => {
    const t = p.age / p.life;
    const yaw = p.age * 12.83 + p.startSize * 293;
    const pitch = p.age * 7.85 + p.life * 83;
    const w = p.startSize * Math.sqrt(Math.max(0.00001, 1 - t ** 4));
    const model = fx.paper.draw(p.color, 1);
    model.set(
      transform(
        [p.x + Math.sin(pitch) * 0.27, p.y, p.z + Math.cos(yaw) * 0.14],
        [pitch, yaw, yaw * 0.77],
        [w, 1, w * 2.54],
      ),
    );
  });
}
