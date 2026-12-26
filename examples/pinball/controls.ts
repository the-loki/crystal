import type { Engine, Optional, Plugin, Step } from "@crystal/engine";
import { bindInput, type Control, InputMap } from "@crystal/input";
import { type Input, round, sound } from "./game.ts";

type Key = Input["key"];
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

function mapping(engine: Engine<Input>) {
  const map = new InputMap<Key>(({ action, down }) => engine.send({ key: action, down }));
  map.add({
    name: "table",
    bindings: [
      { control: "key:ArrowLeft", action: "left" },
      { control: "key:KeyA", action: "left" },
      { control: "key:ArrowRight", action: "right" },
      { control: "key:KeyD", action: "right" },
      { control: "key:Space", action: "launch" },
      { control: "key:KeyR", action: "restart" },
      { control: "zone:left", action: "left" },
      { control: "zone:right", action: "right" },
      { control: "zone:launch", action: "launch" },
      { control: "zone:restart", action: "restart" },
      { control: "button:0", action: "launch" },
      { control: "button:4", action: "left" },
      { control: "button:5", action: "right" },
      { control: "button:9", action: "restart", holdTicks: 36 },
      { control: "axis:0-", action: "left", threshold: 0.5 },
      { control: "axis:0+", action: "right", threshold: 0.5 },
    ],
  });
  return map.add({
    name: "result",
    priority: 1,
    enabled: false,
    exclusive: true,
    bindings: [
      { control: "key:Space", action: "restart" },
      { control: "key:KeyR", action: "restart" },
      { control: "zone:restart", action: "restart" },
      { control: "button:0", action: "restart" },
      { control: "button:9", action: "restart" },
    ],
  });
}

export function controls(
  engine: Engine<Input>,
  canvas: HTMLCanvasElement,
  hit: (x: number, y: number) => Optional<Key>,
): Plugin<Input> {
  const map = mapping(engine);
  let audio: Optional<AudioContext>;
  function gesture() {
    if (window.AudioContext) {
      audio ??= new AudioContext();
      if (audio.state === "suspended") void audio.resume();
    }
  }
  function pointer({ clientX: x, clientY: y, button }: PointerEvent): Optional<Control> {
    if (button !== 0) return;
    const phase = engine.world.singleton(round).phase;
    if (phase === "won" || phase === "lost") return "zone:restart";
    const fallback = phase === "ready" ? "launch" : x < innerWidth / 2 ? "left" : "right";
    return `zone:${hit(x, y) ?? fallback}`;
  }
  const devices = bindInput(canvas, map, { pointer, gesture });
  function effects({ events, world, tick }: Step<Input>) {
    const phase = world.singleton(round).phase;
    map.enable("result", phase === "won" || phase === "lost");
    devices.sample(tick);
    if (audio) for (const { value } of events.read(sound)) play(audio, noises[value]);
  }
  return {
    name: "controls",
    systems: [{ phase: "late", run: effects }],
    dispose() {
      devices.dispose(false);
      return audio?.close();
    },
  };
}
