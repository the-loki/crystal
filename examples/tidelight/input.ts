import type { UI } from "@crystal/2d/ui";
import type { Engine } from "@crystal/engine";
import type { Input } from "./play.ts";
import type { View } from "./view.ts";

export function bindInput(
  canvas: HTMLCanvasElement,
  engine: Engine<Input>,
  ui: UI,
  view: () => View,
) {
  const abort = new AbortController();
  const { signal } = abort;
  const held = new Set<string>();
  const direction = /^(Key[WASD]|Arrow(Up|Down|Left|Right))$/;
  function steer() {
    const down = (a: string, b: string) => Number(held.has(a) || held.has(b));
    const x = down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft");
    const y = down("KeyS", "ArrowDown") - down("KeyW", "ArrowUp");
    engine.send({ type: "swim", ...view().axes(x, y) });
  }
  function command(id?: string) {
    if (id === "dash" || id === "pause" || id === "restart") engine.send({ type: id });
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLAnchorElement) return;
      if (
        !direction.test(e.code) &&
        !["Space", "KeyR", "KeyP", "Escape", "Tab", "Enter"].includes(e.code)
      )
        return;
      if (e.code === "Tab") {
        if (e.target !== canvas) return;
        const first = ui.bounds("pause") ? "pause" : "restart";
        const last = ui.bounds("dash") ? "dash" : "restart";
        if (e.shiftKey ? !ui.focused || ui.focused === first : ui.focused === last) {
          ui.focus();
          return;
        }
      }
      e.preventDefault();
      if (e.repeat) return;
      if (direction.test(e.code)) {
        ui.focus();
        held.add(e.code);
        steer();
      } else if (e.code === "KeyR") command("restart");
      else if (e.code === "KeyP" || e.code === "Escape") command("pause");
      else if (e.code === "Space") command("dash");
      else command(ui.key(e.key, e.shiftKey));
    },
    { signal },
  );
  window.addEventListener(
    "keyup",
    (e) => {
      if (held.delete(e.code)) steer();
    },
    { signal },
  );
  window.addEventListener(
    "blur",
    () => {
      if (held.size) {
        held.clear();
        steer();
      }
      swimPointer = controlPointer = -1;
      ui.pointer("cancel", 0, 0);
    },
    { signal },
  );

  let swimPointer = -1;
  let controlPointer = -1;
  function aim(e: PointerEvent) {
    const target = view().aim({ x: e.clientX, y: e.clientY });
    engine.send({ type: "aim", ...target });
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      if (ui.hit(e.clientX, e.clientY)) {
        controlPointer = e.pointerId;
        ui.pointer("down", e.clientX, e.clientY);
      } else {
        swimPointer = e.pointerId;
        ui.focus();
        aim(e);
      }
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId === swimPointer) aim(e);
      else if (e.pointerId === controlPointer || controlPointer === -1) {
        ui.pointer("move", e.clientX, e.clientY);
        canvas.style.cursor = ui.hovered ? "pointer" : "default";
      }
    },
    { signal },
  );
  function release(e: PointerEvent) {
    if (swimPointer === e.pointerId) swimPointer = -1;
    if (controlPointer === e.pointerId) {
      controlPointer = -1;
      command(ui.pointer(e.type === "pointercancel" ? "cancel" : "up", e.clientX, e.clientY));
    }
  }
  canvas.addEventListener("pointerup", release, { signal });
  canvas.addEventListener("pointercancel", release, { signal });
  return abort;
}
