import type { Engine, Optional } from "@crystal/engine";
import type { Control } from "@crystal/input";
import type { createWardHud } from "../hud/index.ts";
import { type Bindings, look, type Menu } from "./bindings.ts";
import type { WardInput } from "./index.ts";

export type Surface = Pick<ReturnType<typeof createWardHud>, "hit" | "stickRadius">;
interface PointerState {
  canvas: HTMLCanvasElement;
  engine: Pick<Engine<WardInput>, "send" | "tick" | "hz">;
  hud: Surface;
  driver: Bindings;
  menu: Menu;
  thumb?: number;
  mouse?: number;
  camera?: { id: number; x: number; y: number; since: number; mode: "wait" | "held" | "turn" };
}

function select(state: PointerState, e: PointerEvent): Optional<Control> {
  const { menu, canvas, hud } = state;
  const mouse = e.pointerType === "mouse";
  if (!mouse) menu.touch = true;
  if (e.button !== 0) {
    if (mouse && !menu.paused && (e.button === 1 || e.button === 2)) return `mouse:${e.button}`;
    return;
  }
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const x = ((e.clientX - box.left) * canvas.width) / box.width;
  const y = ((e.clientY - box.top) * canvas.height) / box.height;
  const action = hud.hit(x, y);
  if (action && action !== "move") return `zone:${action}`;
  if (menu.paused) return;
  if (action === "move" && !mouse) {
    if (state.thumb !== undefined) return;
    state.thumb = e.pointerId;
    menu.stick = { x, y, dx: 0, dy: 0 };
  } else {
    if (state.camera) return;
    state.camera = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      since: state.engine.tick,
      mode: mouse ? "wait" : "turn",
    };
  }
  canvas.setPointerCapture(e.pointerId);
}

function move(state: PointerState, e: PointerEvent) {
  const { camera, menu, canvas, thumb, driver } = state;
  if (thumb !== e.pointerId && camera?.id !== e.pointerId) return;
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height || menu.paused) return;
  if (thumb === e.pointerId && menu.stick) {
    const s = menu.stick;
    s.dx = ((e.clientX - box.left) * canvas.width) / box.width - s.x;
    s.dy = ((e.clientY - box.top) * canvas.height) / box.height - s.y;
    const span = Math.max(state.hud.stickRadius, Math.hypot(s.dx, s.dy));
    driver.stick(-s.dx / span, -s.dy / span);
  } else if (camera?.id === e.pointerId) {
    const dx = camera.x - e.clientX,
      dy = camera.y - e.clientY;
    if (camera.mode !== "turn" && Math.hypot(dx, dy) < 4) return;
    if (camera.mode === "held") driver.map.release("mouse:0");
    camera.mode = "turn";
    camera.x = e.clientX;
    camera.y = e.clientY;
    if (dx || dy)
      state.engine.send(look((dx * 2 * Math.PI) / box.width, (dy * Math.PI * 0.71) / box.height));
  }
}

function release(state: PointerState, e: PointerEvent) {
  const { map } = state.driver;
  const lifted = e.type === "pointerup" || e.type === "pointermove";
  if (e.pointerType === "mouse") {
    if (e.type !== "pointermove") delete state.mouse;
    if (lifted && e.button !== 0) {
      map.release(`mouse:${e.button}`);
      return;
    }
    map.release("mouse:0");
    if (!lifted) {
      map.release("mouse:1");
      map.release("mouse:2");
    }
  }
  if (e.pointerId === state.thumb) {
    delete state.thumb;
    delete state.menu.stick;
    state.driver.stick(0, 0);
  }
  if (e.pointerId !== state.camera?.id) return;
  if (lifted && !state.menu.paused) {
    move(state, e);
    if (state.camera.mode === "wait") {
      map.press("mouse:0");
      map.release("mouse:0");
    }
  }
  delete state.camera;
}

function clear(state: PointerState) {
  const ids = [state.thumb, state.camera?.id, state.mouse];
  delete state.thumb;
  delete state.mouse;
  delete state.camera;
  delete state.menu.stick;
  const { canvas } = state;
  for (const id of ids)
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}

export function pointers(state: PointerState, signal: AbortSignal) {
  const { canvas, engine, driver } = state;
  const previous = canvas.style.touchAction;
  canvas.style.touchAction = "none";
  const doc = canvas.ownerDocument;
  function press(e: PointerEvent) {
    const control = select(state, e);
    if (e.pointerType !== "mouse") return control;
    if (control) {
      state.mouse = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      driver.map.press(control, `mouse:${e.button}`);
    }
  }
  function cancel() {
    clear(state);
    driver.cancel();
  }
  function hold() {
    const camera = state.camera;
    if (
      camera?.mode === "wait" &&
      engine.tick - camera.since >= engine.hz / 10 &&
      !state.menu.paused
    ) {
      camera.mode = "held";
      driver.map.press("mouse:0");
    }
  }
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  // While another mouse button is held, button transitions arrive as moves.
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || e.button < 0 || e.button > 2) move(state, e);
      else if (e.buttons & [1, 4, 2][e.button]) press(e);
      else release(state, e);
    },
    { signal },
  );
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    canvas.addEventListener(name, (e) => release(state, e), { signal });
  doc.defaultView?.addEventListener("blur", cancel, { signal });
  doc.defaultView?.addEventListener("pagehide", cancel, { signal });
  doc.addEventListener(
    "visibilitychange",
    () => {
      if (doc.hidden) cancel();
    },
    { signal },
  );
  signal.addEventListener(
    "abort",
    () => {
      clear(state);
      canvas.style.touchAction = previous;
    },
    { once: true },
  );
  return { press, cancel, hold };
}
