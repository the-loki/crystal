import type { Mixer, Sound } from "@crystal/audio";
import type { Engine, Optional, Step } from "@crystal/engine";
import { soundscape } from "@crystal/example-sound";
import { pose } from "@crystal/physics";
import { flight, flightEvent } from "../flight/index.ts";
import { type SurveyInput, survey, surveyEvent } from "../survey/index.ts";
import { distance, itinerary } from "../survey/route.ts";
import { conditions, thunder } from "../weather/front.ts";
import { clips } from "./clips.ts";
import { levels } from "./mix.ts";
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

function airframe() {
  const voices = new Map<string, number>();
  let active: Optional<Mixer>,
    paused = false;
  function pausedGain(name: string, level: number) {
    if (!paused) return level;
    return name === "air" ? level * 0.23 : 0;
  }
  return {
    update(mixer: Mixer, at: number, bed: ReturnType<typeof levels>) {
      active = mixer;
      if (mixer.context && "startRendering" in mixer.context) paused = false;
      for (const [clip, { level, rate }] of Object.entries(bed)) {
        const volume = pausedGain(clip, level);
        const id = voices.get(clip);
        if (id === undefined) {
          const group = clip === "turbines" || clip === "fans" ? "engine" : "field";
          const voice = mixer.play(clip, {
            group,
            loop: true,
            priority: 232,
            fadeIn: 0.084,
            at,
            volume,
            rate,
          });
          if (voice !== undefined) voices.set(clip, voice);
        } else mixer.modulate(id, { volume, rate }, 0.067, at);
      }
    },
    pause(value: boolean) {
      if (value === paused || (active?.context && "startRendering" in active.context)) return;
      paused = value;
      if (paused) for (const id of voices.values()) active?.modulate(id, { volume: 0 }, 0.15);
    },
  };
}

function cues() {
  let lastHit = -100,
    lastLock = -100,
    scan = 0,
    boosting = false;
  return (step: Step<SurveyInput>, play: Play) => {
    const { world, tick, events } = step;
    const s = world.singleton(survey);
    const f = world.require(s.pilot, flight);
    const cue = (clip: string, volume: number, rate = 1) =>
      play({ clip, volume, rate, priority: 175 });
    if (f.boost > 0.7 && !boosting) cue("sweep", 0.23);
    boosting = f.boost > 0.34 && (boosting || f.boost > 0.7);
    if (s.scanning && s.locked) {
      if (scan % 11 === 0) cue("scan", 0.114, 1 + Math.min(1, scan / 138) * 0.5);
      scan++;
    } else scan = 0;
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
  const loops = airframe(),
    signals = cues();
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
      if (tick % 3 === 1) {
        mixer.listener({ position, forward: [Math.sin(f.heading), 0, -Math.cos(f.heading)] }, at);
        loops.update(
          mixer,
          at,
          levels(f, height(position[0], position[2]), hush, world.singleton(conditions)),
        );
      }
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
      signals(step, play);
      if (tick % 20 === 1 && hush < 0.91)
        for (const note of music(tick - 1, s.leg, Math.min(1, f.speed / 286)))
          play({ ...note, volume: note.volume * (1 - 0.83 * hush) });
    },
  });
  return {
    name: "heliograph.audio",
    requires: ["heliograph.route"],
    systems: [sound.system],
    operations: sound.operations,
    visible: sound.visible,
    paused: loops.pause,
    dispose: sound.dispose,
  };
}
