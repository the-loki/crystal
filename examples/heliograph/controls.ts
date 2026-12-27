import type { Engine, Optional } from "@crystal/engine";
import { type Binding, type Control, InputMap } from "@crystal/input";
import { type Menu, surfaceControls } from "@crystal/scenery/controls";
import type { createHud } from "./hud/index.ts";
import type { SurveyInput } from "./survey/index.ts";

const flightKeys = {
  thrust: ["key:KeyW", "button:7"],
  brake: ["key:KeyS", "button:6"],
  left: ["key:KeyA", "key:ArrowLeft", "axis:0-"],
  right: ["key:KeyD", "key:ArrowRight", "axis:0+"],
  up: ["key:KeyE", "button:5"],
  down: ["key:KeyQ", "button:4"],
  pull: ["key:ArrowUp", "axis:1-"],
  dive: ["key:ArrowDown", "axis:1+"],
  boost: ["key:ShiftLeft", "key:ShiftRight", "button:1"],
  scan: ["key:Space", "button:0"],
  launch: ["key:Enter", "button:3"],
  guide: ["key:KeyF", "button:12"],
  camera: ["key:KeyC", "button:10"],
  recover: ["key:KeyR", "button:2"],
  restart: ["key:KeyX", "button:14"],
  pause: ["key:Escape", "key:KeyP", "button:9"],
  sun: ["key:KeyN"],
  weather: ["key:KeyB"],
  scope: ["key:KeyK"],
  tour: ["key:KeyJ"],
  lastView: ["key:Comma"],
  nextView: ["key:Period"],
  previous: ["key:BracketLeft"],
  next: ["key:BracketRight"],
  divide: ["key:Backslash"],
  resolution: ["key:KeyY"],
  fog: ["key:KeyU"],
  ao: ["key:KeyI"],
  bloom: ["key:KeyO"],
  exposure: ["key:KeyL"],
  assist: ["key:KeyG", "button:13"],
  hud: ["key:KeyH", "button:11"],
  map: ["key:KeyM", "button:8"],
  jobs: ["key:KeyZ"],
  roam: ["key:KeyT", "button:15"],
  skip: [],
  zoomIn: ["key:Equal", "key:NumpadAdd"],
  zoomOut: ["key:Minus", "key:NumpadSubtract"],
  leviathan: ["key:Digit1"],
  windgate: ["key:Digit2"],
  eastport: ["key:Digit3"],
  beacon: ["key:Digit4"],
  transect: ["key:Digit5"],
  spillway: ["key:Digit6"],
  convoy: ["key:Digit7"],
  prism: ["key:Digit8"],
  home: ["key:Home", "key:Backspace"],
  panLeft: ["axis:2-"],
  panRight: ["axis:2+"],
  panUp: ["axis:3-"],
  panDown: ["axis:3+"],
} as const satisfies Record<string, Control[]>;
export type FlightAction = keyof typeof flightKeys;

function clamp(value: number, max: number) {
  return Math.max(-max, Math.min(max, value));
}
export function lookAt(dx: number, dy: number): SurveyInput {
  return { type: "look", yaw: clamp(dx * 2, 1) * Math.PI, pitch: clamp(dy * 1.5, 0.98) };
}
export function flightBindings(send: (input: SurveyInput) => void, pause: () => void) {
  const axis = {
    thrust: 0,
    brake: 0,
    left: 0,
    right: 0,
    up: 0,
    down: 0,
    pull: 0,
    dive: 0,
    boost: 0,
  };
  const view = { panLeft: 0, panRight: 0, panUp: 0, panDown: 0 };
  const map = new InputMap<FlightAction>(({ action, down, value }) => {
    switch (action) {
      case "left":
      case "right":
      case "pull":
      case "dive":
      case "up":
      case "down":
      case "thrust":
      case "brake":
      case "boost":
        axis[action] = value;
        send({
          type: "axes",
          thrust: axis.thrust,
          turn: axis.right - axis.left,
          lift: axis.up - axis.down,
          pitch: axis.pull - axis.dive,
          brake: axis.brake > 0.25,
          boost: axis.boost > 0.25,
        });
        break;
      case "panLeft":
      case "panRight":
      case "panUp":
      case "panDown":
        view[action] = value;
        send(lookAt((view.panRight - view.panLeft) * 0.5, (view.panUp - view.panDown) * 0.65));
        break;
      case "pause":
        if (down) pause();
        break;
      case "leviathan":
      case "windgate":
      case "eastport":
      case "beacon":
      case "transect":
      case "spillway":
      case "convoy":
      case "prism":
        if (down) send({ type: "track", site: action });
        break;
      case "lastView":
      case "nextView":
      case "tour":
        if (down) send({ type: action });
        break;
      case "scan":
        send({ type: "scan", down });
        break;
      default:
        if (down) send({ type: action });
    }
  });
  const bindings: Binding<FlightAction>[] = [];
  for (const action of Object.keys(flightKeys) as FlightAction[]) {
    bindings.push({ action, control: `zone:${action}` });
    for (const control of flightKeys[action]) bindings.push({ action, control });
  }
  return map.add({ name: "surveyor", bindings });
}

export function controls(
  engine: Engine<SurveyInput>,
  canvas: HTMLCanvasElement,
  hud: Pick<ReturnType<typeof createHud>, "pick" | "hit" | "chartOpen">,
  menu: Menu,
) {
  return surfaceControls(engine, canvas, {
    name: "heliograph.input",
    menu,
    hit: hud.hit,
    pick(x, y): Optional<SurveyInput> {
      const mark = hud.pick(x, y);
      if (mark) return { type: "pin", ...mark };
    },
    wheel(delta): Optional<SurveyInput> {
      if (hud.chartOpen()) return { type: delta > 0 ? "zoomOut" : "zoomIn" };
    },
    bind: flightBindings,
    wake: (i) => i.type !== "look" && i.type !== "axes" && i.type !== "scan",
    look: lookAt,
  });
}
