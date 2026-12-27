import type { UI } from "@crystal/2d/ui";
import type { Engine, Optional } from "@crystal/engine";
import type { Input, Progress } from "./play.ts";

export function fitSurface(engine: Engine<Input>) {
  const area = innerHeight * innerWidth;
  const ratio = Math.min(
    1.6,
    devicePixelRatio,
    2560 / Math.max(innerHeight, innerWidth),
    Math.sqrt((2560 * 1440) / area),
  );
  engine.resize(innerWidth, innerHeight, ratio);
}

export function bind(
  engine: Engine<Input>,
  canvas: HTMLCanvasElement,
  ui: UI,
  state: () => Progress,
) {
  const controller = new AbortController();
  const { signal } = controller;
  const send = (value: Input) => engine.send(value);
  let drag: Optional<{ id: number; x: number; y: number; down: string; distance: number }>;
  function activate(id: string) {
    if (id === "home") {
      location.assign("../");
      return;
    }
    if (id.startsWith("site")) send({ type: "focus", site: Number(id.at(-1)) });
    if (id === "light") send({ type: "toggle" });
    if (id === "photo") {
      ui.pointer("cancel", 0, 0);
      send({ type: "photo" });
    }
    if (id === "back") send({ type: "overview" });
    if (id === "reset") send({ type: "reset" });
  }
  function press(e: PointerEvent) {
    if (drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const x = e.clientX,
      y = e.clientY;
    ui.pointer("down", x, y);
    const down = ui.hit(x, y) ?? "";
    drag = { id: e.pointerId, x, y, down, distance: 0 };
    const s = state();
    if (down === "hold" && !s.lit[s.selected]) send({ type: "hold", active: true });
  }
  function move(e: PointerEvent) {
    const x = e.clientX,
      y = e.clientY;
    ui.pointer("move", x, y);
    canvas.style.cursor = ui.hovered ? "pointer" : drag ? "grabbing" : "grab";
    if (!drag || drag.down || e.pointerId !== drag.id) return;
    const dx = x - drag.x,
      dy = y - drag.y;
    drag.distance += Math.hypot(dx, dy);
    drag.x = x;
    drag.y = y;
    if (dx || dy) send({ type: "orbit", yaw: dx * -0.0035, pitch: dy * 0.0024, zoom: 0 });
  }
  function lift(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return;
    const { down, distance } = drag;
    drag = undefined;
    const action = ui.pointer("up", e.clientX, e.clientY);
    const s = state();
    if (down === "hold") {
      if (s.lit[s.selected]) send({ type: "overview" });
      else send({ type: "hold", active: false });
    } else if (action) activate(action);
    else if (s.photo && distance < 5) send({ type: "photo" });
  }
  function cancel() {
    ui.pointer("cancel", 0, 0);
    drag = undefined;
    send({ type: "cancel" });
  }
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === "Tab") {
      if (e.target !== canvas) return;
      const last = ui.bounds("hold")
        ? "hold"
        : ui.bounds("reset")
          ? "reset"
          : ui.bounds("site2")
            ? "site2"
            : "photo";
      if (e.shiftKey ? !ui.focused || ui.focused === "photo" : ui.focused === last) {
        ui.focus();
        return;
      }
    }
    if (e.key === "Tab" || e.key === " " || e.key.startsWith("Arrow")) e.preventDefault();
    if (e.repeat) return;
    if (e.code === "Tab") {
      ui.key(e.key, e.shiftKey);
      return;
    }
    if (e.code === "Enter" && ui.focused) {
      activate(ui.focused);
      return;
    }
    if (["Digit1", "Digit2", "Digit3"].includes(e.code))
      activate(`site${Number(e.code.at(-1)) - 1}`);
    if (e.code === "Escape") send({ type: state().photo ? "photo" : "overview" });
    if (e.code === "KeyP") activate("photo");
    if (e.code === "KeyM") activate("light");
    if (e.code === "KeyR") activate("reset");
    if (e.code === "Space") send({ type: "hold", active: true });
    if (e.code.startsWith("Arrow"))
      send({
        type: "orbit",
        yaw: e.code === "ArrowRight" ? 0.12 : e.code === "ArrowLeft" ? -0.12 : 0,
        pitch: 0,
        zoom: e.code === "ArrowUp" ? -0.12 : e.code === "ArrowDown" ? 0.12 : 0,
      });
  }
  function resize() {
    fitSurface(engine);
    if (engine.inspect().paused) void engine.render();
  }
  canvas.addEventListener("pointerdown", press, { signal });
  canvas.addEventListener("pointermove", move, { signal });
  canvas.addEventListener("pointerup", lift, { signal });
  canvas.addEventListener("pointercancel", cancel, { signal });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      send({ type: "orbit", yaw: 0, pitch: 0, zoom: Math.sign(e.deltaY) * 0.057 });
    },
    { signal, passive: false },
  );
  window.addEventListener("keydown", key, { signal });
  window.addEventListener(
    "keyup",
    (e) => {
      if (e.code === "Space") send({ type: "hold", active: false });
    },
    { signal },
  );
  window.addEventListener("blur", cancel, { signal });
  window.addEventListener("resize", resize, { signal });
  window.addEventListener(
    "pagehide",
    (e) => {
      if (!e.persisted) void engine.dispose();
    },
    { signal },
  );
  return controller;
}
