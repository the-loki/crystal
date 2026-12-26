import { type Engine, operation, replayOperations, schema as s, type World } from "@crystal/engine";
import { pose, vehicleState } from "@crystal/physics";
import { gateHalfWidth, gates, liveries, type RaceInput, race, racer } from "./race.ts";
import { courseLength } from "./road.ts";

const actions = ["launch", "recover", "restart", "camera", "assist", "hud"] as const;
const pedal = s.number({ minimum: 0, maximum: 1 });
const axis = s.number({ minimum: -1, maximum: 1 });
const drive = { gas: pedal, left: axis, brake: pedal, boost: s.boolean(), handbrake: s.boolean() };
const look = {
  yaw: s.number({ minimum: -Math.PI, maximum: Math.PI }),
  pitch: s.number({ minimum: -0.14, maximum: 0.85 }),
};
export const raceCommand = s.anyOf([
  s.object({ type: s.enum(["drive"]), ...drive }),
  s.object({ type: s.enum(["look"]), ...look }),
  s.object({ type: s.enum(actions) }),
]);

export function timing(world: World) {
  const { cars, rails: _, ...state } = world.singleton(race);
  const order = cars.map((id, index) => {
    const driver = world.require(id, racer);
    return { id, name: liveries[index].name, ...driver };
  });
  const next = gates[order[0].lastGate + 1];
  const car = world.get(cars[0], vehicleState);
  return {
    ...state,
    courseLength,
    player: order[0],
    field: order.slice(1),
    ...(next
      ? {
          target: {
            distance: next[0],
            lane: next[1],
            radius: gateHalfWidth,
            remaining: next[0] - order[0].distance,
          },
        }
      : {}),
    ...(car ? { rpm: car.rpm, gear: car.gear, grounded: car.grounded } : {}),
  };
}

export function raceOperations(engine: Engine<RaceInput>, stats: () => unknown) {
  return [
    ...replayOperations(engine, { scene: "saltline/v1", input: raceCommand }),
    operation({
      id: "race.state",
      permission: "read",
      summary:
        "Read lap, standings, m/s and next charge gate. Positive lane values are left. Start by holding gas, then steer into the luminous pads.",
      input: s.object({}),
      run: () => timing(engine.world),
    }),
    operation({
      id: "race.car",
      permission: "debug",
      summary: "Read the chassis and all wheel contacts and speeds. Zero is the player.",
      input: s.object({ index: s.integer({ minimum: 0, maximum: liveries.length - 1 }) }),
      run({ index }) {
        const world = engine.world,
          id = world.singleton(race).cars[index];
        return { id, pose: world.require(id, pose), telemetry: world.get(id, vehicleState) };
      },
    }),
    operation({
      id: "race.stats",
      permission: "debug",
      summary: "Read visible counts, level of detail and active track elements",
      input: s.object({}),
      run: stats,
    }),
    operation({
      id: "race.drive",
      permission: "write",
      summary:
        "Hold pedals and steering until the next command. Positive steers left. Gas above .05 starts the countdown.",
      input: s.object(drive),
      run: (args) => engine.send({ type: "drive", ...args }),
    }),
    operation({
      id: "race.control",
      permission: "write",
      summary:
        "Start the countdown, recover with a penalty, reset the race or toggle view, assistance or instruments",
      input: s.object({ action: s.enum(actions) }),
      run: ({ action }) => engine.send({ type: action }),
    }),
    operation({
      id: "race.look",
      permission: "write",
      summary:
        "Orbit the player camera by absolute yaw and pitch offsets in radians. Use zero to return.",
      input: s.object(look),
      run: (args) => engine.send({ type: "look", ...args }),
    }),
  ];
}
