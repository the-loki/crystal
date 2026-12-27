import type { Optional } from "@crystal/core";
import type { Control, InputMap } from "./index.ts";

export interface BrowserOptions {
  pointer?(event: PointerEvent): Optional<Control>;
  gesture?(): void;
}

function typing(event: KeyboardEvent) {
  const target = event.target;
  return (
    event.defaultPrevented ||
    event.isComposing ||
    event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    (target instanceof Element &&
      !!target.closest("input,textarea,select,button,a[href],[contenteditable]"))
  );
}

function keyboard<A extends string>(
  win: Window,
  map: InputMap<A>,
  options: BrowserOptions,
  signal: AbortSignal,
) {
  win.addEventListener(
    "keydown",
    (event) => {
      const control = `key:${event.code}` as const;
      if (typing(event) || !map.accepts(control)) return;
      event.preventDefault();
      if (event.repeat) return;
      options.gesture?.();
      map.press(control);
    },
    { signal },
  );
  win.addEventListener("keyup", (event) => map.release(`key:${event.code}`), { signal });
}

function pointerControl(event: PointerEvent): Control {
  return event.pointerType === "mouse" ? `mouse:${event.button}` : "zone:touch";
}

function pointers<A extends string>(
  canvas: HTMLElement,
  map: InputMap<A>,
  options: BrowserOptions,
  signal: AbortSignal,
) {
  const active = new Set<number>();
  const select = options.pointer ?? pointerControl;
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (event.defaultPrevented) return;
      const control = select(event);
      if (!control || !map.accepts(control)) return;
      canvas.setPointerCapture(event.pointerId);
      active.add(event.pointerId);
      options.gesture?.();
      map.press(control, `pointer:${event.pointerId}`);
    },
    { signal },
  );
  function release({ pointerId }: PointerEvent) {
    if (active.delete(pointerId)) map.release(`pointer:${pointerId}`);
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    canvas.addEventListener(type, release, { signal });
  return () => {
    for (const id of active) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    active.clear();
  };
}

function readPads(nav: Navigator) {
  try {
    return nav.getGamepads?.() ?? [];
  } catch (error) {
    if (error instanceof DOMException && error.name === "SecurityError") return [];
    throw error;
  }
}

export function bindInput<A extends string>(
  canvas: HTMLElement,
  map: InputMap<A>,
  options: BrowserOptions = {},
) {
  const doc = canvas.ownerDocument;
  const win = doc.defaultView;
  if (!win) throw Error("An input surface needs a browser window");
  const events = new AbortController();
  const { signal } = events;
  keyboard(win, map, options, signal);
  const release = pointers(canvas, map, options, signal);
  let focused = !doc.hidden;
  function blur() {
    focused = false;
    release();
    map.cancel();
  }
  win.addEventListener("blur", blur, { signal });
  win.addEventListener("pagehide", blur, { signal });
  win.addEventListener(
    "focus",
    () => {
      focused = !doc.hidden;
    },
    { signal },
  );
  doc.addEventListener(
    "visibilitychange",
    () => {
      if (doc.hidden) blur();
      else focused = doc.hasFocus();
    },
    { signal },
  );
  win.addEventListener("gamepaddisconnected", (event) => map.disconnect(event.gamepad.index), {
    signal,
  });
  return {
    sample(tick: number) {
      if (!signal.aborted) map.sample(tick, focused ? readPads(win.navigator) : undefined);
    },
    dispose(notify = true) {
      if (signal.aborted) return;
      events.abort();
      release();
      map.reset(notify);
    },
  };
}
