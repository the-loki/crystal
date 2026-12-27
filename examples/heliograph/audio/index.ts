import type { Sound } from "@crystal/audio";
import { type Engine, operation, type Step, schema } from "@crystal/engine";
import { soundscape } from "@crystal/example-sound";
import { pose } from "@crystal/physics";
import { flight, flightEvent } from "../flight/index.ts";
import { type SurveyInput, survey, surveyEvent } from "../survey/index.ts";
import { distance, itinerary } from "../survey/route.ts";
import { thunder } from "../weather/front.ts";
import { acoustics } from "./acoustics.ts";
import { clips } from "./clips.ts";
import { music } from "./score.ts";

type Play = (signal: Sound) => void;
type Height = (x: number, z: number) => number;
const button = {
  ink: "#ffca72",
  glass: "#091d24e8",
  rim: "#ffeec277",
  shortcutWhenHidden: true,
  box() {
    const size = innerWidth < 640 ? 38 : 42;
    return { x: innerWidth - size - 16, y: 16, size };
  },
};

function cues() {
  let lastHit = -100,
    lastLock = -100,
    scan = 0,
    boosting = false;
  return (step: Step<SurveyInput>, play: Play) => {
    const { world, tick, events } = step;
    const s = world.singleton(survey);
    const f = world.require(s.pilot, flight);
    for (const {
      value: { point, seed },
    } of events.read(thunder)) {
      play({
        clip: "thunder",
        position: point,
        refDistance: 1450,
        maxDistance: 6900,
        volume: 0.65,
        rate: 0.906 + 0.026 * (seed % 7),
        priority: 191,
        group: "field",
      });
    }
    if (s.tour) return;
    const cue = (clip: string, volume: number, rate = 1) =>
      play({ clip, volume, rate, priority: 175 });
    if (f.boost > 0.7 && !boosting) cue("sweep", 0.23);
    boosting = f.boost > 0.34 && (boosting || f.boost > 0.7);
    if (s.scanning && s.locked) {
      if (scan % 11 === 0) cue("scan", 0.114, 1 + Math.min(1, scan / 138) * 0.5);
      scan++;
    } else scan = 0;
    for (const { value: e } of events.read(flightEvent)) {
      if (e.type === "land" || e.type === "takeoff")
        cue("clutch", 0.23, e.type === "land" ? 1.05 : 0.75);
      if (e.type === "crash" || (e.type === "scrape" && tick - lastHit > 13)) {
        lastHit = tick;
        cue("contact", e.type === "crash" ? 0.61 : 0.23, e.type === "crash" ? 0.68 : 1);
      }
    }
    for (const { value: e } of events.read(surveyEvent)) {
      switch (e.type) {
        case "gate":
          cue("ping", 0.129, 0.71 + 0.08 * (s.node % 5));
          break;
        case "lost":
        case "lock":
          if (tick - lastLock > 18) {
            cue(e.type, 0.196);
            lastLock = tick;
          }
          break;
        case "trial":
        case "link":
          cue("link", 0.23, 0.86 + 0.049 * e.leg);
          break;
        case "launch":
        case "depart":
        case "recover":
          cue("sweep", 0.22);
          break;
        case "totality":
        case "report":
          cue("corona", 0.24, e.type === "report" ? 1 : 0.5);
          break;
      }
    }
  };
}

export function createFlightAudio(engine: Engine<SurveyInput>, height: Height) {
  const disabled = new URLSearchParams(globalThis.location?.search).get("audio") === "off";
  const space = acoustics(engine.resources, height);
  const plugin = {
    name: "heliograph.audio",
    requires: ["heliograph.route"],
    paused: space.pause,
  };
  const status = operation({
    id: "survey.sound",
    permission: "read",
    input: schema.object({}),
    summary:
      "Inspect the listener, active spatial layers and their decoded sample budget. Control the field group through audio.mix.",
    run: () =>
      disabled ? { state: "disabled", bytes: 0, clips: 0, denied: 0, layers: [] } : space.inspect(),
  });
  if (disabled) return { ...plugin, systems: [], operations: [status], visible() {}, dispose() {} };
  const signals = cues();
  const sound = soundscape(engine, {
    button,
    clips: clips(engine.resources),
    groups: { music: 1, engine: 1, field: 1 },
    run(step, play, mixer, at) {
      const { tick, world } = step;
      const s = world.singleton(survey),
        f = world.require(s.pilot, flight);
      const position = world.require(s.pilot, pose).position;
      const hush = s.phase === "totality" ? 1 - Math.abs(s.age / 420 - 1) ** 3 : 0;
      space.update(step, mixer, at, play);
      signals(step, play);
      if (s.tour) return;
      if (tick % 182 === 1 && (s.phase === "flight" || s.phase === "roam")) {
        for (const [i, { target }] of itinerary.entries()) {
          if (distance(position, target) < 1500)
            play({
              clip: "tower",
              volume: 0.172,
              rate: 0.73 + i * 0.086,
              position: target,
              group: "field",
              priority: 72,
              refDistance: 88,
              maxDistance: 1500,
            });
        }
      }
      if (tick % 20 === 1 && hush < 0.91)
        for (const note of music(tick - 1, s.leg, Math.min(1, f.speed / 286)))
          play({ ...note, volume: note.volume * (1 - 0.83 * hush) });
    },
  });
  return {
    ...plugin,
    systems: [sound.system],
    operations: [...sound.operations, status],
    visible: sound.visible,
    dispose: sound.dispose,
  };
}
