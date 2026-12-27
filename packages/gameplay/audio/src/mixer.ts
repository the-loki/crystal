import { event, type Optional, type Step } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";
import { type Effect, fillEffect } from "./effects.ts";
import {
  type Listener,
  listen,
  move,
  type Panner,
  type Placement,
  type Point,
  panner,
} from "./spatial.ts";

export interface MixerOptions {
  context?: AudioContext | OfflineAudioContext;
  memory?: Memory;
  voices?: number;
  volume?: number;
  groups?: Readonly<Record<string, number>>;
}
export interface Playback extends Placement {
  group?: string;
  volume?: number;
  loop?: boolean;
  rate?: number;
  priority?: number;
  fadeIn?: number;
  at?: number;
}
export interface Sound extends Omit<Playback, "at"> {
  clip: string;
}
export const sound = event<Sound>("audio.play");
interface Clip {
  buffer: AudioBuffer;
  reservation: Optional<Reservation>;
  bytes: number;
}
interface Voice {
  id: number;
  clip: string;
  group: string;
  priority: number;
  end: number;
  source: AudioBufferSourceNode;
  gain: Channel;
  rate: Ramp;
  panner: Optional<Panner>;
}

function bounded(value: number, low = 0, high = 1) {
  if (!Number.isFinite(value) || value < low || value > high)
    throw RangeError("Invalid audio parameter");
  return value;
}

function checkName(id: string) {
  if (!id.trim() || id.length > 64) throw RangeError("Invalid audio name");
}

class Ramp {
  #param: AudioParam;
  #from: number;
  #to: number;
  #start = 0;
  #end = 0;
  constructor(param: AudioParam, initial: number) {
    this.#param = param;
    param.value = this.#from = this.#to = initial;
  }
  get target() {
    return this.#to;
  }
  check(at: number) {
    if (at < this.#start) throw RangeError("Schedule fades in chronological order");
  }
  fade(value: number, seconds: number, at: number) {
    this.check(at);
    const param = this.#param;
    let current = this.#to;
    if (this.#end > this.#start && at <= this.#end) {
      current =
        this.#from + ((this.#to - this.#from) * (at - this.#start)) / (this.#end - this.#start);
      param.cancelScheduledValues(at);
      if (at > this.#start) param.linearRampToValueAtTime(current, at);
    }
    // Anchor a later ramp even when the preceding one has already finished.
    param.setValueAtTime(seconds ? current : value, at);
    if (seconds) param.linearRampToValueAtTime(value, at + seconds);
    this.#from = current;
    this.#to = value;
    this.#start = at;
    this.#end = at + seconds;
  }
}

class Channel extends Ramp {
  readonly node: GainNode;
  constructor(context: BaseAudioContext, volume: number) {
    const node = context.createGain();
    super(node.gain, volume);
    this.node = node;
  }
}

export class Mixer {
  #context: Optional<AudioContext | OfflineAudioContext>;
  #owned: boolean;
  #taps = new Set<AudioNode>();
  #memory: Optional<Memory>;
  #levels = new Map<string, number>();
  #outputs = new Map<string, Channel>();
  #clips = new Map<string, Clip>();
  #voices = new Map<number, Voice>();
  #nodes = new Set<Voice>();
  #limit: number;
  #lastStart = 0;
  #dropped = 0;
  #stolen = 0;
  #next = 0;
  #bytes = 0;
  #disposed = false;

  constructor({ context, memory, volume = 1, groups = {}, voices = 24 }: MixerOptions = {}) {
    if (!Number.isInteger(voices) || voices < 1 || voices > 128)
      throw RangeError("Invalid voice limit");
    this.#limit = voices;
    this.#context = context;
    this.#owned = !context;
    this.#memory = memory;
    this.#levels.set("master", bounded(volume));
    if (Object.keys(groups).length > 32) throw RangeError("Too many audio groups");
    for (const [name, gain] of Object.entries(groups)) {
      checkName(name);
      if (name === "master") throw Error("Reserved audio group");
      this.#levels.set(name, bounded(gain));
    }
    if (context && "startRendering" in context) this.#attach(context);
  }

  #attach(context: BaseAudioContext) {
    context.addEventListener("statechange", this.#reclaim);
    for (const [id, volume] of this.#levels) {
      const output = new Channel(context, volume);
      output.node.connect(this.#outputs.get("master")?.node ?? context.destination);
      this.#outputs.set(id, output);
    }
  }

  #active() {
    if (this.#disposed) throw Error("Mixer was disposed");
  }

  get context() {
    return this.#context;
  }

  async unlock(event: Event) {
    this.#active();
    if (this.#context && "startRendering" in this.#context) return false;
    if (
      !(event instanceof Event) ||
      !event.isTrusted ||
      !["click", "mousedown", "pointerdown", "pointerup", "touchend", "keydown"].includes(
        event.type,
      ) ||
      navigator.userActivation?.isActive === false ||
      typeof AudioContext === "undefined"
    )
      return false;
    this.#context ??= new AudioContext({ latencyHint: "interactive" });
    const context = this.#context;
    if (context.state === "closed") return false;
    if (context.state !== "running") await context.resume();
    if (this.#disposed || context.state !== "running") return false;
    if (!this.#outputs.size) this.#attach(context);
    return true;
  }

  tap(sink: AudioNode) {
    this.#active();
    const master = this.#outputs.get("master")?.node;
    if (
      !master ||
      sink.context !== this.#context ||
      sink === this.#context?.destination ||
      this.#taps.has(sink)
    )
      throw Error("Expected a new output on an active mixer context");
    master.connect(sink);
    this.#taps.add(sink);
    let attached = true;
    return () => {
      if (!attached) return;
      attached = false;
      if (this.#taps.delete(sink)) master.disconnect(sink);
    };
  }

  add(id: string, input: AudioBuffer | Effect) {
    this.#active();
    checkName(id);
    if (this.#clips.has(id)) throw Error("Duplicate audio clip");
    const rate = 48000;
    const samples =
      "kind" in input
        ? Math.round(
            rate * bounded(input.seconds ?? (input.kind === "impact" ? 0.24 : 2), 0.001, 30),
          )
        : input.numberOfChannels * input.length;
    const bytes = samples * 4;
    const reservation = this.#memory?.reserve(`Audio ${id}`, { ram: bytes });
    try {
      let buffer: AudioBuffer;
      if ("kind" in input) {
        buffer = new AudioBuffer({ length: samples, numberOfChannels: 1, sampleRate: rate });
        fillEffect(buffer.getChannelData(0), rate, input.kind, input.seed);
      } else buffer = input;
      this.#clips.set(id, { buffer, reservation, bytes });
      this.#bytes += bytes;
    } catch (error) {
      reservation?.release();
      throw error;
    }
  }

  volume(group: string, target: number, seconds = 0, at = this.#context?.currentTime ?? 0) {
    this.#active();
    if (!this.#levels.has(group)) throw Error("Unknown audio group");
    bounded(target);
    bounded(seconds, 0, Infinity);
    const time = Math.max(this.#context?.currentTime ?? 0, bounded(at, 0, Infinity));
    this.#outputs.get(group)?.fade(target, seconds, time);
    this.#levels.set(group, target);
  }

  remove(id: string) {
    const clip = this.#clips.get(id);
    if (!clip) return false;
    for (const voice of this.#nodes) if (voice.clip === id) this.#release(voice, true);
    this.#clips.delete(id);
    clip.reservation?.release();
    this.#bytes -= clip.bytes;
    return true;
  }

  #release(voice: Voice, stop = false) {
    if (!this.#nodes.delete(voice)) return;
    this.#voices.delete(voice.id);
    voice.source.onended = null;
    if (stop) voice.source.stop();
    voice.source.disconnect();
    voice.panner?.disconnect();
    voice.gain.node.disconnect();
  }

  #reclaim = () => {
    // An offline render can finish while a looping source has no scheduled end.
    if (this.#context?.state === "closed") for (const voice of this.#nodes) this.#release(voice);
  };

  #candidate(time: number) {
    if (time < this.#lastStart) throw RangeError("Schedule playback in chronological order");
    let victim: Optional<Voice>;
    for (const voice of this.#voices.values()) {
      // A completed interval still needs its node until the offline graph renders.
      if (voice.end <= time) this.#voices.delete(voice.id);
      else if (!victim || voice.priority < victim.priority) victim = voice;
    }
    return this.#voices.size < this.#limit ? undefined : victim;
  }

  modulate(
    id: number,
    { volume, rate }: Pick<Playback, "volume" | "rate">,
    seconds = 0,
    at = this.#context?.currentTime ?? 0,
  ) {
    const voice = this.#voices.get(id);
    // One-shot playback lengths and scheduled fade-outs must remain fixed.
    if (!voice || voice.end !== Infinity) return false;
    if (volume === undefined && rate === undefined) throw TypeError("Expected volume or rate");
    const time = Math.max(voice.source.context.currentTime, bounded(at, 0, Infinity));
    bounded(seconds, 0, Infinity);
    if (volume !== undefined) {
      bounded(volume);
      voice.gain.check(time);
    }
    if (rate !== undefined) voice.rate.fade(bounded(rate, 0.125, 8), seconds, time);
    if (volume !== undefined) voice.gain.fade(volume, seconds, time);
    return true;
  }

  move(id: number, value: Point | number, at = this.#context?.currentTime ?? 0) {
    return move(this.#voices.get(id)?.panner, value, bounded(at, 0, Infinity));
  }

  time({ tick, dt }: Pick<Step<unknown>, "tick" | "dt">) {
    const context = this.#context;
    return context && "startRendering" in context ? (tick - 1) * dt : (context?.currentTime ?? 0);
  }

  step(step: Pick<Step<unknown>, "events" | "tick" | "dt">) {
    for (const { value } of step.events.read(sound)) {
      this.play(value.clip, { ...value, at: this.time(step) });
    }
  }

  listener(value: Listener, at = this.#context?.currentTime ?? 0) {
    this.#active();
    if (!this.#context || !this.#outputs.size || this.#context.state === "closed") return false;
    listen(this.#context.listener, value, bounded(at, 0, Infinity));
    return true;
  }

  play(clip: string, options: Playback = {}): Optional<number> {
    const {
      group = "master",
      volume = 1,
      fadeIn = 0,
      loop = false,
      at,
      priority = 0,
      rate = 1,
    } = options;
    this.#active();
    const entry = this.#clips.get(clip);
    if (!entry || !this.#levels.has(group)) throw Error("Unknown clip or group");
    const context = this.#context;
    const output = this.#outputs.get(group);
    if (
      !context ||
      !output ||
      context.state === "closed" ||
      (!("startRendering" in context) && context.state !== "running")
    ) {
      this.#dropped++;
      return;
    }
    const time = Math.max(context.currentTime, bounded(at ?? context.currentTime, 0, Infinity));
    bounded(volume);
    bounded(rate, 0.125, 8);
    bounded(priority, 0, 255);
    bounded(fadeIn, 0, Infinity);
    const victim = this.#candidate(time);
    if (victim && victim.priority > priority) {
      this.#dropped++;
      return;
    }
    const spatial = panner(context, options, time);
    if (victim) {
      this.stop(victim.id, 0, time);
      this.#voices.delete(victim.id);
      this.#stolen++;
    }
    const source = context.createBufferSource();
    source.buffer = entry.buffer;
    source.loop = loop;
    const speed = new Ramp(source.playbackRate, rate);
    const gain = new Channel(context, fadeIn ? 0 : volume);
    if (fadeIn) gain.fade(volume, fadeIn, time);
    if (spatial) source.connect(spatial);
    (spatial ?? source).connect(gain.node).connect(output.node);
    const end = loop ? Infinity : time + entry.buffer.duration / rate;
    const voice = {
      id: ++this.#next,
      clip,
      group,
      priority,
      end,
      source,
      gain,
      rate: speed,
      panner: spatial,
    };
    source.onended = () => this.#release(voice);
    this.#voices.set(voice.id, voice);
    this.#nodes.add(voice);
    source.start(time);
    this.#lastStart = time;
    return voice.id;
  }

  stop(id: number, fadeOut = 0, at = this.#context?.currentTime ?? 0) {
    const voice = this.#voices.get(id);
    if (!voice) return false;
    bounded(at, 0, Infinity);
    bounded(fadeOut, 0, Infinity);
    const time = Math.max(voice.source.context.currentTime, at);
    if (time >= voice.end) return false;
    if (fadeOut) voice.gain.fade(0, fadeOut, time);
    voice.end = Math.min(voice.end, time + fadeOut);
    voice.source.stop(voice.end);
    if (voice.end <= voice.source.context.currentTime) this.#release(voice);
    return true;
  }

  inspect({ offset = 0, limit = 16 } = {}) {
    this.#reclaim();
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 64
    )
      throw RangeError("Invalid clip page");
    const context = this.#context;
    const state =
      this.#disposed || context?.state === "closed"
        ? "closed"
        : !context || !this.#outputs.size
          ? "locked"
          : "startRendering" in context
            ? "offline"
            : context.state;
    let index = 0;
    const clips = [];
    for (const [id, { buffer, bytes }] of this.#clips) {
      if (index++ < offset) continue;
      clips.push({ id, bytes, seconds: buffer.duration, channels: buffer.numberOfChannels });
      if (clips.length === limit) break;
    }
    const voices = Array.from(
      this.#voices.values(),
      ({ id, clip, group, priority, source, gain, rate }) => ({
        id,
        clip,
        group,
        priority,
        loop: source.loop,
        volume: gain.target,
        rate: rate.target,
      }),
    );
    return {
      state,
      active: this.#voices.size,
      limit: this.#limit,
      bytes: this.#bytes,
      stolen: this.#stolen,
      dropped: this.#dropped,
      groups: Object.fromEntries(this.#levels),
      voices,
      clips,
      ...(index < this.#clips.size && { nextOffset: index }),
    };
  }

  async dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const voice of this.#nodes) this.#release(voice, true);
    for (const name of this.#clips.keys()) this.remove(name);
    for (const output of this.#outputs.values()) output.node.disconnect();
    this.#outputs.clear();
    this.#taps.clear();
    const context = this.#context;
    this.#context = undefined;
    context?.removeEventListener("statechange", this.#reclaim);
    if (this.#owned && context && "close" in context && context.state !== "closed")
      await context.close();
  }
}
