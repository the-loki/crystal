import { type Engine, operation, replayOperations, schema as s } from "@crystal/engine";
import type { Basin } from "./basin.ts";
import type { createFlight, Warp } from "./flight/index.ts";
import { ceiling, limit } from "./flight/terrain.ts";
import { progress, type SurveyInput, survey } from "./survey/index.ts";
import { itinerary } from "./survey/route.ts";

import { scopeActions } from "./survey/scope.ts";
import { contracts } from "./survey/trials.ts";

import { tourActions } from "./tour/control.ts";
import { ids, shotAt, viewOf, views } from "./tour/views.ts";
import { skies, times } from "./weather/cycle.ts";

const actions = [
  "launch",
  "guide",
  "recover",
  "restart",
  "assist",
  "map",
  "jobs",
  "hud",
  "camera",
  "skip",
  "roam",
  "zoomIn",
  "zoomOut",
  "home",
] as const;
const axis = s.number({ minimum: -1, maximum: 1 });
const coordinate = s.number({ minimum: -limit, maximum: limit });
const angle = s.number({ minimum: -Math.PI, maximum: Math.PI });
export const surveyCommand = s.anyOf([
  s.object({ type: s.enum(actions) }),
  s.object({ type: s.enum(scopeActions) }),
  s.object({ type: s.enum(tourActions) }),
  s.object({
    type: s.enum(["view"]),
    id: s.enum(ids),
    progress: s.optional(s.number({ minimum: 0, maximum: 1 })),
    playing: s.optional(s.boolean()),
  }),
  s.object({ type: s.enum(["sun"]), preset: s.optional(s.enum(times)) }),
  s.object({ type: s.enum(["weather"]), preset: s.optional(s.enum(skies)) }),
  s.object({ type: s.enum(["track"]), site: s.enum(contracts.map((t) => t.id)) }),
  s.object({ type: s.enum(["pin"]), x: coordinate, z: coordinate }),
  s.object({
    type: s.enum(["axes"]),
    thrust: s.number({ minimum: 0, maximum: 1 }),
    brake: s.boolean(),
    turn: axis,
    lift: axis,
    pitch: axis,
    boost: s.boolean(),
  }),
  s.object({
    type: s.enum(["look"]),
    yaw: angle,
    pitch: s.number({ minimum: -0.98, maximum: 0.98 }),
  }),
  s.object({ type: s.enum(["scan"]), down: s.boolean() }),
]);

export function surveyOperations(
  engine: Engine<SurveyInput>,
  basin: Pick<Basin, "stats" | "terrain" | "heightAt" | "levelAt" | "climate">,
  canWarp: (warp: Warp) => boolean,
  moving: ReturnType<typeof createFlight>["moving"],
) {
  return [
    operation({
      id: "survey.views",
      permission: "read",
      summary:
        "Discover tour cameras and shot lengths. Inspect a camera at an optional fraction. Queue survey.input view from the apron or report.",
      input: s.object({
        id: s.optional(s.enum(ids)),
        progress: s.optional(s.number({ minimum: 0, maximum: 1 })),
      }),
      run({ id, progress = 0 }) {
        if (!id)
          return views.map(({ id, title, feature, frames, hour }) => ({
            id,
            title,
            feature,
            frames,
            hour,
          }));
        const { frames } = viewOf(id);
        const frame = Math.round(progress * frames);
        return { id, frame, frames, ...shotAt(id, frame, engine.tick / engine.hz, 16 / 9) };
      },
    }),
    operation({
      id: "survey.trials",
      permission: "read",
      summary:
        "Discover free-flight assignments and staging poses. Queue track with a site id from the apron, report or free flight.",
      input: s.object({}),
      run: () => contracts,
    }),
    ...replayOperations(engine, { scene: "heliograph/v1", input: surveyCommand, maxTicks: 36000 }),
    operation({
      id: "survey.state",
      permission: "read",
      summary:
        "Read flight controls, altitude, speed, mission, optional next fix and field task cues. X east, Y up, -Z north. Metres and clockwise radians.",
      input: s.object({}),
      run: () => progress(engine.world, basin.heightAt),
    }),
    operation({
      id: "survey.chart",
      permission: "read",
      summary:
        "List survey stations or read a leg's approach points, limits and scan duration in ticks.",
      input: s.object({
        leg: s.optional(s.integer({ minimum: 0, maximum: itinerary.length - 1 })),
      }),
      run: ({ leg }) =>
        leg === undefined
          ? itinerary.map(({ title, key, target, code }, leg) => ({
              leg,
              title,
              key,
              target,
              code,
            }))
          : itinerary[leg],
    }),
    operation({
      id: "survey.input",
      permission: "write",
      summary:
        "Queue launch for guidance. Manual axes take over. Positive turn steers right. Hold scan only when locked. Toggle guide to rejoin or recover to a checkpoint.",
      input: s.object({ action: surveyCommand }),
      run: ({ action }) => engine.send(action),
    }),
    operation({
      id: "survey.weather",
      permission: "read",
      summary:
        "Read solar time, weather transitions, wind, rain, sand, fog and lightning at a point in metres and pending thunder at the listener.",
      input: s.object({ position: s.optional(s.vector(3)) }),
      run({ position }) {
        return basin.climate.report(position ?? engine.world.singleton(survey).last);
      },
    }),
    operation({
      id: "survey.ground",
      permission: "read",
      summary: "Sample terrain and water height in metres before planning a route.",
      input: s.object({ x: coordinate, z: coordinate }),
      run: ({ x, z }) => {
        const elevation = basin.terrain(x, z);
        const water = basin.levelAt(x, z);
        return {
          elevation,
          surface: Math.max(0, basin.heightAt(x, z)),
          ...(elevation < water && { water }),
        };
      },
    }),
    operation({
      id: "survey.jump",
      permission: "debug",
      summary:
        "Place the pilot in clear air. Ends the scored mission and enters free flight. Excluded from player tapes.",
      input: s.object({
        x: coordinate,
        y: s.number({ minimum: 0, maximum: ceiling }),
        z: coordinate,
        heading: angle,
      }),
      run: ({ x, y, z, heading }) => {
        const warp: Warp = { position: [x, y, z], heading };
        if (!canWarp(warp)) throw RangeError("Position obstructed or below terrain");
        return engine.send({ type: "jump", warp });
      },
    }),
    operation({
      id: "survey.stats",
      permission: "debug",
      summary:
        "Inspect the last submitted camera and weather, moving hulls, terrain, resident detail, shadow pages and streaming budgets.",
      input: s.object({}),
      async run() {
        return { ...(await basin.stats()), moving: moving() };
      },
    }),
  ];
}
