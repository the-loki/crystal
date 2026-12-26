import type { Engine, Optional, Plugin } from "@crystal/engine";
import { type Binding, bindInput, type Control, InputMap } from "@crystal/input";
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
    for (const control of common[action])
      bindings.push({
        action,
        control,
        threshold:
          control.startsWith("axis") || action === "gas" || action === "brake" ? 0.015 : 0.5,
      });
  }
  return map.add({ name: "driver", bindings });
}

function inspectCar(
  canvas: HTMLCanvasElement,
  send: (input: RaceInput) => void,
  signal: AbortSignal,
) {
  let finger: Optional<Pick<PointerEvent, "pointerId" | "clientX" | "clientY">>;
  function release() {
    if (finger) send({ type: "look", yaw: 0, pitch: 0 });
    finger = undefined;
  }
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!finger || finger.pointerId !== e.pointerId) return;
      const yaw = clamp(((finger.clientX - e.clientX) / canvas.clientWidth) * 2) * Math.PI;
      const pitch = clamp(((finger.clientY - e.clientY) / canvas.clientHeight) * 1.2, -0.14, 0.85);
      send({ type: "look", yaw, pitch });
    },
    { signal },
  );
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    canvas.addEventListener(
      type,
      (e) => {
        if (e.pointerId === finger?.pointerId) release();
      },
      { signal },
    );
  }
  window.addEventListener("blur", release, { signal });
  return (event: PointerEvent) => {
    if (finger) return;
    canvas.setPointerCapture(event.pointerId);
    finger = event;
  };
}

export function controls(
  engine: Engine<RaceInput>,
  canvas: HTMLCanvasElement,
  hit: (x: number, y: number) => Optional<HudAction>,
  menu: { paused: boolean; touch: boolean },
): Plugin<RaceInput> {
  const abort = new AbortController();
  function pausedPads() {
    if (!menu.paused || abort.signal.aborted) return;
    devices.sample(engine.tick);
    if (menu.paused) requestAnimationFrame(pausedPads);
  }
  function pause() {
    menu.paused = !menu.paused;
    if (menu.paused) {
      void engine.pause();
      requestAnimationFrame(pausedPads);
      void engine.render();
    } else engine.start();
  }
  const send = (input: RaceInput) => {
    if (menu.paused && input.type !== "drive" && input.type !== "look") pause();
    engine.send(input);
  };
  const map = raceBindings(send, pause);
  const drag = inspectCar(canvas, send, abort.signal);
  function pointer(event: PointerEvent): Optional<Control> {
    if (event.button !== 0) return;
    if (event.pointerType === "touch") menu.touch = true;
    const box = canvas.getBoundingClientRect();
    const action = hit(
      ((event.clientX - box.x) * canvas.width) / box.width,
      ((event.clientY - box.y) * canvas.height) / box.height,
    );
    if (action) return `zone:${action}`;
    if (!menu.paused) drag(event);
  }
  const devices = bindInput(canvas, map, { pointer });
  return {
    name: "saltline.input",
    systems: [{ phase: "late", run: ({ tick }) => devices.sample(tick) }],
    dispose() {
      abort.abort();
      devices.dispose(false);
    },
  };
}
