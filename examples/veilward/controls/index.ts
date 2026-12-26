import { type Engine, type Module, schema as s } from "@crystal/engine";
import { bindInput } from "@crystal/input";
import { bindings, type Menu } from "./bindings.ts";
import { pointers, type Surface } from "./pointer.ts";

const actions = [
  "start",
  "restart",
  "retry",
  "jump",
  "dodge",
  "burst",
  "lock",
  "heal",
  "hud",
] as const;
export type WardInput =
  | { type: "move"; left: number; forward: number }
  | { type: "look"; yaw: number; pitch: number }
  | { type: "attack" | "parry"; down: boolean }
  | { type: (typeof actions)[number] };

const axis = s.number({ minimum: -1, maximum: 1 });
const angle = s.number({ minimum: -Math.PI, maximum: Math.PI });
export const wardCommand = s.anyOf([
  s.object({ type: s.enum(["move"]), left: axis, forward: axis }),
  s.object({ type: s.enum(["look"]), yaw: angle, pitch: angle }),
  s.object({ type: s.enum(["attack", "parry"]), down: s.boolean() }),
  s.object({ type: s.enum(actions) }),
]);

export function controls(
  engine: Engine<WardInput>,
  canvas: HTMLCanvasElement,
  hud: Surface,
  menu: Menu,
): Module<WardInput> {
  const abort = new AbortController();
  const send = (input: WardInput) => engine.send(input);
  let frame = 0,
    last = engine.tick,
    replayEnd = 0;
  const driver = bindings(send, menu, toggle);
  const pointer = pointers({ engine, canvas, hud, menu, driver }, abort.signal);
  const devices = bindInput(canvas, driver.map, { pointer: pointer.press });
  function pausedPads() {
    if (abort.signal.aborted || !menu.paused) return;
    devices.sample(engine.tick);
    if (menu.paused) frame = requestAnimationFrame(pausedPads);
  }
  function toggle() {
    pointer.cancel();
    menu.paused = !menu.paused;
    if (menu.paused) {
      void engine.pause();
      void engine.render();
      frame = requestAnimationFrame(pausedPads);
    } else {
      cancelAnimationFrame(frame);
      last = engine.tick;
      engine.start();
    }
  }
  if (menu.paused) frame = requestAnimationFrame(pausedPads);
  return {
    name: "veilward.input",
    systems: [],
    draw({ tick }) {
      if (menu.paused || tick === last) return;
      const seconds = Math.min(0.1, (tick - last) / engine.hz);
      if (!last) replayEnd = engine.inspect().replay?.endTick ?? 0;
      last = tick;
      if (tick <= replayEnd) return;
      devices.sample(tick);
      pointer.hold();
      driver.aim(seconds);
    },
    dispose() {
      cancelAnimationFrame(frame);
      abort.abort();
      devices.dispose(false);
    },
  };
}
