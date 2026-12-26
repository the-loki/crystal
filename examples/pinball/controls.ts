import type { Engine, Optional, Plugin, Step } from "@crystal/engine";
import { bindInput, type Control, InputMap } from "@crystal/input";
import { type Input, round } from "./game.ts";

type Key = Input["key"];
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
  function pointer({ clientX: x, clientY: y, button }: PointerEvent): Optional<Control> {
    if (button !== 0) return;
    const phase = engine.world.singleton(round).phase;
    if (phase === "won" || phase === "lost") return "zone:restart";
    const fallback = phase === "ready" ? "launch" : x < innerWidth / 2 ? "left" : "right";
    return `zone:${hit(x, y) ?? fallback}`;
  }
  const devices = bindInput(canvas, map, { pointer });
  function effects({ world, tick }: Step<Input>) {
    const phase = world.singleton(round).phase;
    map.enable("result", phase === "won" || phase === "lost");
    devices.sample(tick);
  }
  return {
    name: "controls",
    systems: [{ phase: "late", run: effects }],
    dispose() {
      devices.dispose(false);
    },
  };
}
