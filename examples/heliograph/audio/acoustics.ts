import type { Mixer, Sound } from "@crystal/audio";
import type { Optional, Step } from "@crystal/engine";
import { pose } from "@crystal/physics";
import { BudgetError, type Memory } from "@crystal/resources";
import { flight } from "../flight/state.ts";
import { type SurveyInput, survey } from "../survey/state.ts";
import { cycle } from "../weather/cycle.ts";
import { conditions } from "../weather/front.ts";
import { type Ear, ear } from "./ear.ts";
import { field, type Source } from "./field.ts";
import { rack, soundBed } from "./rack.ts";
import { spatialBuffer } from "./reflections.ts";
import { accents, beds } from "./textures.ts";

const sources = { ...beds, ...accents };
type Clip = keyof typeof sources;

export function bank(memory: Memory) {
  const ready = new Set<Clip>();
  let bytes = 0,
    denied = 0,
    retry = 0;
  function ensure(bus: Pick<Mixer, "add">, clip: Clip, tick: number) {
    if (ready.has(clip)) return true;
    if (tick < retry) return false;
    try {
      // Includes the longest 24 kHz scratch track, its pre-roll and the
      // AudioBuffer copy, until the mixer assumes its permanent accounting.
      const scratch = memory.reserve("HELIOGRAPH field synthesis", { ram: 1024 * 1024 });
      let buffer: AudioBuffer;
      try {
        buffer = spatialBuffer(clip, sources[clip]());
      } finally {
        scratch.release();
      }
      bus.add(clip, buffer);
      bytes += buffer.length * buffer.numberOfChannels * 4;
      ready.add(clip);
      return true;
    } catch (error) {
      if (!(error instanceof BudgetError)) throw error;
      retry = tick + 120;
      denied++;
      return false;
    }
  }
  return {
    ensure,
    ready: (id: Clip) => ready.has(id),
    stats: () => ({ bytes, clips: ready.size, denied }),
  };
}

export function acoustics(memory: Memory, height: (x: number, z: number) => number) {
  const samples = bank(memory);
  const loops = rack();
  let active: Optional<Mixer>, listener: Optional<Ear>;
  let layers: Source[] = [];
  let touring = false;
  function update(step: Step<SurveyInput>, mixer: Mixer, at: number, play: (sound: Sound) => void) {
    const { tick, dt, world } = step;
    const s = world.singleton(survey),
      f = world.require(s.pilot, flight);
    const tour = !!s.tour;
    if (tour === touring && active && tick % 3 !== 1) return;
    if (tour && !touring) {
      for (const voice of mixer.inspect().voices)
        if (voice.group === "music") mixer.stop(voice.id, 0.18, at);
    }
    active = mixer;
    touring = tour;
    const position = world.require(s.pilot, pose).position;
    listener = ear(s, f, position, tick, dt, world.singleton(cycle).hour);
    mixer.listener(listener, at);
    const ground = height(listener.position[0], listener.position[2]);
    const weather = world.singleton(conditions);
    const mix = field(listener, weather, tick);
    const channels = soundBed(f, listener, ground, weather, mix.wind, tour);
    layers = [];
    let loaded = false;
    // Stagger cold loops so a camera cut cannot synthesize a whole district
    // on one presentation. Both live and offline use the same simulation ticks.
    for (const layer of mix.layers) {
      if (!samples.ready(layer.clip)) {
        if (loaded || !samples.ensure(mixer, layer.clip, tick)) continue;
        loaded = true;
      }
      layers.push(layer);
      channels.push(layer);
    }
    loops.update(mixer, at, channels);
    for (const hit of mix.events) {
      if (!samples.ensure(mixer, hit.clip, tick)) continue;
      const { clip, volume, rate, pan } = hit;
      play({ clip, volume, rate, pan, group: "field", priority: 106 });
    }
  }
  function pause(value: boolean) {
    if (active?.context && !("startRendering" in active.context)) loops.pause(value);
  }
  function inspect() {
    const context = active?.context;
    const state = !context ? "locked" : "startRendering" in context ? "offline" : context.state;
    return { state, ...samples.stats(), touring, ...(listener && { listener }), layers };
  }
  return { update, pause, inspect };
}
