import type { Engine, Optional, Plugin } from "@crystal/engine";
import { type Binding, type Control, InputMap } from "@crystal/input";
import { surfaceControls } from "@crystal/scenery/controls";
import { clamp } from "./driving.ts";
import type { HudAction } from "./hud/index.ts";
import type { RaceInput } from "./race.ts";

const common = {
  gas: ["key:KeyW", "key:ArrowUp", "button:7"],
  brake: ["key:KeyS", "key:ArrowDown", "button:6"],
  left: ["key:KeyA", "key:ArrowLeft", "axis:0-"],
  right: ["key:KeyD", "key:ArrowRight", "axis:0+"],
  boost: ["key:Space", "button:0"],
  handbrake: ["key:ShiftLeft", "key:ShiftRight", "button:1"],
  launch: ["key:Enter", "button:3"],
  camera: ["key:KeyC", "button:5"],
  pause: ["key:Escape", "key:KeyP", "button:9"],
  recover: ["key:KeyR", "button:2"],
  restart: ["key:KeyX", "button:8"],
  assist: ["key:KeyM", "button:4"],
  hud: ["key:KeyH", "button:12"],
} as const satisfies Record<HudAction, Control[]>;

export function raceBindings(send: (input: RaceInput) => void, pause: () => void) {
  const drive = { left: 0, right: 0, gas: 0, brake: 0, boost: 0, handbrake: 0 };
  const map = new InputMap<HudAction>(({ action, down, value }) => {
    switch (action) {
      case "left":
      case "right":
      case "gas":
      case "brake":
      case "boost":
      case "handbrake": {
        drive[action] = down ? value : 0;
        send({
          type: "drive",
          left: drive.left - drive.right,
          gas: drive.gas,
          brake: drive.brake,
          handbrake: drive.handbrake > 0.25,
          boost: drive.boost > 0.25,
        });
        return;
      }
      case "pause":
        if (down) pause();
        return;
      default:
        if (down) send({ type: action });
    }
  });
  const bindings: Binding<HudAction>[] = [];
  for (const action of Object.keys(common) as HudAction[]) {
    bindings.push({ action, control: `zone:${action}` });
    for (const control of common[action]) bindings.push({ action, control });
  }
  return map.add({ name: "driver", bindings });
}

export function controls(
  engine: Engine<RaceInput>,
  canvas: HTMLCanvasElement,
  hit: (x: number, y: number) => Optional<HudAction>,
  menu: { paused: boolean; touch: boolean },
): Plugin<RaceInput> {
  return surfaceControls(engine, canvas, {
    name: "saltline.input",
    menu,
    hit,
    bind: raceBindings,
    wake: (i) => i.type !== "drive" && i.type !== "look",
    look: (dx, dy) => ({
      type: "look",
      yaw: clamp(dx * 2) * Math.PI,
      pitch: clamp(dy * 1.2, -0.14, 0.85),
    }),
  });
}
