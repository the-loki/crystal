import { type Binding, type Control, InputMap } from "@crystal/input";
import type { HudAction, HudState } from "../hud/index.ts";
import type { WardInput } from "./index.ts";

export type Menu = Pick<HudState, "paused" | "touch" | "stick"> & Partial<Pick<HudState, "phase">>;
type Action =
  | Exclude<HudAction, "move">
  | "left"
  | "right"
  | "forward"
  | "back"
  | "west"
  | "east"
  | "up"
  | "down"
  | "confirm";
const keys = {
  left: ["key:KeyA", "key:ArrowLeft", "axis:0-"],
  right: ["key:KeyD", "key:ArrowRight", "axis:0+"],
  forward: ["key:KeyW", "key:ArrowUp", "axis:1-"],
  back: ["key:KeyS", "key:ArrowDown", "axis:1+"],
  west: ["axis:2-"],
  east: ["axis:2+"],
  up: ["axis:3-"],
  down: ["axis:3+"],
  attack: ["key:KeyJ", "mouse:0", "button:2", "button:7"],
  parry: ["key:KeyK", "mouse:2", "button:4", "button:6"],
  jump: ["key:Space"],
  dodge: ["key:ShiftLeft", "key:ShiftRight", "button:1"],
  lock: ["key:KeyQ", "mouse:1", "button:5", "button:11"],
  burst: ["key:KeyE", "button:3"],
  heal: ["key:KeyF", "button:12"],
  hud: ["key:KeyH", "button:13"],
  retry: ["key:KeyR", "button:8"],
  restart: [],
  confirm: ["button:0"],
  start: ["key:Enter", "key:NumpadEnter", "button:15"],
  pause: ["key:Escape", "button:9"],
} as const satisfies Record<Action, readonly Control[]>;
const config: Binding<Action>[] = [];
for (const action of Object.keys(keys) as Action[]) {
  for (const control of keys[action]) config.push({ action, control });
  config.push({ action, control: `zone:${action}` });
}

const paused = config
  .filter(({ action }) => ["confirm", "pause", "start", "restart", "retry", "hud"].includes(action))
  .map(
    ({ control, action }): Binding<Action> => ({
      control,
      action: action === "confirm" || action === "start" ? "pause" : action,
    }),
  );

function confirm(menu: Menu) {
  if (menu.phase === "title") return "start";
  if (menu.phase === "down") return "retry";
  if (menu.phase === "victory") return "restart";
  return "jump";
}
export function look(yaw: number, pitch: number): WardInput {
  const limit = (value: number) => Math.max(-Math.PI, Math.min(Math.PI, value || 0));
  return { type: "look", yaw: limit(yaw), pitch: limit(pitch) };
}

function motion(send: (input: WardInput) => void, menu: Menu) {
  const axes = { left: 0, right: 0, forward: 0, back: 0, west: 0, east: 0, up: 0, down: 0 };
  let stickLeft = 0,
    stickForward = 0,
    left = 0,
    forward = 0;
  function move() {
    const limit = (value: number) => Math.max(-1, Math.min(1, value));
    const x = limit(axes.left - axes.right + stickLeft);
    const z = limit(axes.forward - axes.back + stickForward);
    if (x === left && z === forward) return;
    left = x;
    forward = z;
    send({ type: "move", left, forward });
  }
  function stick(x: number, z: number) {
    stickLeft = x;
    stickForward = z;
    move();
  }
  function aim(seconds: number) {
    const yaw = axes.west - axes.east,
      pitch = axes.up - axes.down;
    if (!menu.paused && seconds > 0 && (yaw || pitch))
      send(look(yaw * seconds * 3.2, pitch * seconds * 2.35));
  }
  return { axes, stick, move, aim };
}

export function bindings(send: (input: WardInput) => void, menu: Menu, toggle: () => void) {
  const { axes, stick, move, aim } = motion(send, menu);
  function switchMenu() {
    toggle();
    map.enable("menu", menu.paused);
  }
  const map = new InputMap<Action>(({ action, value, down }) => {
    const type = action === "confirm" ? confirm(menu) : action;
    if (type === "pause") {
      if (down) switchMenu();
      return;
    }
    if (menu.paused) {
      if (!down || (type !== "retry" && type !== "restart" && type !== "hud")) return;
      switchMenu();
    }
    switch (type) {
      case "left":
      case "right":
      case "forward":
      case "back":
        axes[type] = value;
        move();
        return;
      case "west":
      case "east":
      case "up":
      case "down":
        axes[type] = value;
        return;
      case "attack":
      case "parry":
        send({ type, down });
        return;
      default:
        if (down) send({ type });
    }
  })
    .add({ name: "ward", bindings: config })
    .add({ name: "menu", bindings: paused, exclusive: true, priority: 1, enabled: menu.paused });
  return {
    map,
    stick,
    aim,
    cancel() {
      stick(0, 0);
      map.cancel();
    },
  };
}

export type Bindings = ReturnType<typeof bindings>;
