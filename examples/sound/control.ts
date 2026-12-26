import type { Mixer } from "@crystal/audio";

export interface Button {
  box(): { x: number; y: number; size: number };
  ink: string;
  glass: string;
  rim: string;
  shortcutWhenHidden?: boolean;
}

const markup = `
<style>
.crystal-sound {position:fixed;z-index:3;color:var(--ink);font:600 14px/1.2 system-ui,sans-serif;user-select:none;touch-action:manipulation}
.crystal-sound button,.crystal-sound label {box-sizing:border-box;border:1px solid var(--rim);color:inherit;background:var(--glass);box-shadow:inset 0 1px 1px #fff2,0 2px 5px #01112032}
.crystal-sound button {display:grid;place-items:center;cursor:pointer;border-radius:50%;padding:0;height:100%;width:100%;background-image:linear-gradient(160deg,#fff1,transparent 50%,#00121f15)}
.crystal-sound button:hover {border-color:currentColor}
.crystal-sound button:active {transform:scale(.94)}
.crystal-sound :focus-visible {outline:2px solid #ffdf90;outline-offset:3px}
.crystal-sound svg {display:block;width:53%;height:53%;overflow:visible}
.crystal-sound [aria-checked=true] .mute,.crystal-sound [aria-checked=false] .waves {display:none}
.crystal-sound label {position:absolute;top:calc(100% + 10px);width:198px;background:color-mix(in srgb,var(--glass),#041419 40%);border-radius:16px;box-shadow:0 5px 22px #0003;padding:12px 16px 5px}
.crystal-sound span {float:right;font-variant-numeric:tabular-nums}
.crystal-sound input {display:block;accent-color:var(--ink);cursor:pointer;touch-action:none;box-sizing:border-box;width:100%;height:32px;margin:3px 0}
</style>
<button type="button" role="switch" aria-label="音效" aria-keyshortcuts="V" aria-checked="false" title="开启音效 (V)">
  <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">
    <path d="M3 9h3.5L12 4.5v15L6.5 15H3q-1 0-1-1v-4q0-1 1-1Z" fill="currentColor" stroke-width="1"/>
    <path class="mute" d="m16.5 9.5 5 5m0-5-5 5"/>
    <path class="waves" d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>
  </svg>
</button>
<label hidden>音效音量<span></span><input type="range" aria-label="音效音量" min="0" max="100"></label>`;

export function controls(mixer: Mixer, options: Button, start: () => void) {
  const root = document.createElement("div");
  root.className = "crystal-sound";
  root.innerHTML = markup;
  const button = root.querySelector("button");
  const slider = root.querySelector("input");
  const panel = root.querySelector("label");
  const number = root.querySelector("span");
  if (!button || !slider || !panel || !number) throw Error("Missing audio controls");
  const abort = new AbortController();
  const { signal } = abort;
  root.style.setProperty("--ink", options.ink);
  root.style.setProperty("--glass", options.glass);
  root.style.setProperty("--rim", options.rim);
  const layout = () => {
    const { x, y, size } = options.box();
    Object.assign(root.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${size}px`,
      height: `${size}px`,
    });
    panel.style.left = `${Math.max(8 - x, Math.min(size / 2 - 99, innerWidth - 206 - x))}px`;
  };
  const hide = () => {
    panel.hidden = true;
    if (root.contains(document.activeElement)) document.querySelector("canvas")?.focus();
  };
  const update = () => {
    slider.value = String(Math.round(100 * mixer.inspect().groups.master));
    number.textContent = `${slider.value}%`;
    slider.setAttribute("aria-valuetext", number.textContent);
  };
  let busy = false;
  const toggle = async (event: Event) => {
    if (!event.isTrusted || busy || (root.hidden && !options.shortcutWhenHidden)) return;
    busy = true;
    try {
      const context = mixer.context;
      const mute = context && "close" in context && context.state === "running";
      if (mute) await context.suspend();
      else if (!(await mixer.unlock(event))) return;
      if (signal.aborted) return;
      if (!mute) start();
      button.setAttribute("aria-checked", String(!mute));
      button.title = mute ? "开启音效 (V)" : "关闭音效 (V)";
      panel.hidden = !!mute || root.hidden;
      update();
    } finally {
      busy = false;
    }
  };
  const shortcut = (event: KeyboardEvent) => {
    if (event.currentTarget === window && event.code !== "Tab" && !panel.hidden) hide();
    if (event.code !== "KeyV" || event.ctrlKey || event.altKey || event.metaKey || event.repeat)
      return;
    event.preventDefault();
    void toggle(event);
  };
  root.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.code === "Escape") hide();
    else shortcut(event);
  });
  root.addEventListener("keyup", (event) => event.stopPropagation());
  const focusCanvas = () => document.querySelector("canvas")?.focus({ preventScroll: true });
  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
    focusCanvas();
  });
  button.addEventListener("focus", () => {
    if (button.getAttribute("aria-checked") === "true") {
      update();
      panel.hidden = false;
    }
  });
  button.addEventListener("click", (event) => {
    void toggle(event);
  });
  slider.addEventListener("pointerup", focusCanvas);
  slider.addEventListener("input", () => {
    mixer.volume("master", Number(slider.value) / 100, 0.04);
    update();
  });
  window.addEventListener("keydown", shortcut, { signal });
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!(event.target instanceof Node && root.contains(event.target))) hide();
    },
    { signal },
  );
  window.addEventListener("resize", layout, { signal });
  root.addEventListener("focusout", (event) => {
    if (event.relatedTarget instanceof Node && !root.contains(event.relatedTarget))
      panel.hidden = true;
  });
  layout();
  document.body.append(root);
  return {
    visible(show: boolean) {
      if (root.hidden === show) {
        root.hidden = !show;
        if (!show) hide();
      }
    },
    dispose() {
      abort.abort();
      root.remove();
    },
  };
}
