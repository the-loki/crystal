import type { Engine, Optional, Plugin } from "@crystal/engine";
import { bindInput, type Control, type InputMap } from "@crystal/input";
export interface Menu {
  paused: boolean;
  touch: boolean;
}
function orbit<Input>(
  canvas: HTMLCanvasElement,
  send: (input: Input) => void,
  look: (dx: number, dy: number) => Input,
  signal: AbortSignal,
) {
  let finger: Optional<Pick<PointerEvent, "pointerId" | "clientX" | "clientY">>;
  function release() {
    if (finger) send(look(0, 0));
    finger = undefined;
  }
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!finger || finger.pointerId !== e.pointerId) return;
      send(
        look(
          (finger.clientX - e.clientX) / Math.max(1, canvas.clientWidth),
          (finger.clientY - e.clientY) / Math.max(1, canvas.clientHeight),
        ),
      );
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

export function surfaceControls<Input, A extends string>(
  engine: Engine<Input>,
  canvas: HTMLCanvasElement,
  options: {
    name: string;
    hit: (x: number, y: number) => Optional<A>;
    menu: Menu;
    bind: (send: (input: Input) => void, pause: () => void) => InputMap<A>;
    wake: (input: Input) => boolean;
    look: (dx: number, dy: number) => Input;
    pick?: (x: number, y: number) => Optional<Input>;
    wheel?: (delta: number) => Optional<Input>;
  },
): Plugin<Input> {
  const { hit, menu } = options;
  let frame = 0;
  const abort = new AbortController();
  function pausedPads() {
    if (!menu.paused || abort.signal.aborted) return;
    devices.sample(engine.tick);
    if (menu.paused) frame = requestAnimationFrame(pausedPads);
  }
  function pause() {
    menu.paused = !menu.paused;
    if (menu.paused) {
      void engine.pause();
      frame = requestAnimationFrame(pausedPads);
      void engine.render();
    } else {
      cancelAnimationFrame(frame);
      engine.start();
    }
  }
  const send = (input: Input) => {
    if (engine.inspect().replay?.active) return;
    if (menu.paused && options.wake(input)) pause();
    engine.send(input);
  };
  const map = options.bind(send, pause);
  const drag = orbit(canvas, send, options.look, abort.signal);
  function pointer(event: PointerEvent): Optional<Control> {
    if (event.button !== 0) return;
    if (event.pointerType === "touch") menu.touch = true;
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.x) * canvas.width) / box.width;
    const y = ((event.clientY - box.y) * canvas.height) / box.height;
    const action = hit(x, y);
    if (action) return `zone:${action}`;
    if (menu.paused) return;
    const picked = options.pick?.(x, y);
    if (picked !== undefined) send(picked);
    else drag(event);
  }
  if (options.wheel)
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (menu.paused || !e.deltaY || e.ctrlKey) return;
        const input = options.wheel?.(e.deltaY);
        if (input === undefined) return;
        e.preventDefault();
        send(input);
      },
      { signal: abort.signal, passive: false },
    );
  const devices = bindInput(canvas, map, { pointer });
  return {
    name: options.name,
    systems: [{ phase: "late", run: ({ tick }) => devices.sample(tick) }],
    dispose() {
      cancelAnimationFrame(frame);
      abort.abort();
      devices.dispose(false);
    },
  };
}
