import type { Engine, Optional, Plugin, Step } from "@crystal/engine";
import { type Input, round, sound } from "./game.ts";

type Key = Input["key"];
const codes: Record<string, Key> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  Space: "launch",
  KeyR: "restart",
};
const noises = {
  launch: [165, 37, 0.155],
  flipper: [275, 32, 0.064],
  drum: [250, 90, 0.15],
  sling: [720, 190, 0.084],
  gate: [970, 955, 0.24],
  lantern: [1200, 1050, 0.21],
  win: [260, 950, 0.62],
  drain: [330, 48, 0.45],
};

function play(audio: AudioContext, [from, to, duration]: number[]) {
  const oscillator = audio.createOscillator(),
    volume = audio.createGain(),
    t = audio.currentTime;
  oscillator.type = duration < 0.17 ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(from, t);
  oscillator.frequency.exponentialRampToValueAtTime(to, t + duration);
  volume.gain.setValueAtTime(0.0001, t);
  volume.gain.exponentialRampToValueAtTime(0.125, t + 0.003);
  volume.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  oscillator.connect(volume).connect(audio.destination);
  oscillator.start(t);
  oscillator.stop(t + duration);
}

export function controls(
  engine: Engine<Input>,
  canvas: HTMLCanvasElement,
  hit: (x: number, y: number) => Optional<Key>,
): Plugin<Input> {
  const active = new Map<number | string, Key>();
  const binding = new AbortController();
  const { signal } = binding;
  let audio: Optional<AudioContext>;
  function hold(source: number | string, key: Key) {
    if (active.has(source)) return;
    if (window.AudioContext) {
      audio ??= new AudioContext();
      if (audio.state === "suspended") void audio.resume();
    }
    if (![...active.values()].includes(key)) engine.send({ key, down: true });
    active.set(source, key);
  }
  function release(source: number | string) {
    const key = active.get(source);
    active.delete(source);
    if (key && ![...active.values()].includes(key)) engine.send({ key, down: false });
  }
  bind(engine, canvas, hit, signal, hold, release);
  window.addEventListener(
    "blur",
    () => {
      for (const source of active.keys()) release(source);
    },
    { signal },
  );
  function effects({ events }: Step<Input>) {
    if (!audio) return;
    for (const { value } of events.read(sound)) play(audio, noises[value]);
  }
  return {
    name: "controls",
    systems: [{ phase: "late", run: effects }],
    dispose() {
      binding.abort();
      return audio?.close();
    },
  };
}

function bind(
  engine: Engine<Input>,
  canvas: HTMLCanvasElement,
  hit: (x: number, y: number) => Optional<Key>,
  signal: AbortSignal,
  hold: (source: number | string, key: Key) => void,
  release: (source: number | string) => void,
) {
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || !codes[e.code]) return;
      e.preventDefault();
      if (!e.repeat) hold(e.code, codes[e.code]);
    },
    { signal },
  );
  window.addEventListener("keyup", (e) => release(e.code), { signal });
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      const phase = engine.world.singleton(round).phase;
      const side = e.clientX < innerWidth / 2 ? "left" : "right";
      const key =
        phase === "won" || phase === "lost"
          ? "restart"
          : (hit(e.clientX, e.clientY) ?? (phase === "ready" ? "launch" : side));
      canvas.setPointerCapture(e.pointerId);
      hold(e.pointerId, key);
    },
    { signal },
  );
  for (const type of ["pointerup", "lostpointercapture", "pointercancel"] as const)
    canvas.addEventListener(type, (e) => release(e.pointerId), { signal });
}
