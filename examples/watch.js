const dialog = document.querySelector("#player");
const stage = dialog.querySelector(".stage");
const note = dialog.querySelector("#watch-note");
const exit = dialog.querySelector(".exit");
const toggle = dialog.querySelector(".toggle");
const step = dialog.querySelector(".step");
const again = dialog.querySelector(".again");
const progress = dialog.querySelector("progress");
const [elapsed, duration] = dialog.querySelectorAll(".time span");
const film = dialog.querySelector("#film span");
const choice = dialog.querySelector("#film select");
const playbackState = dialog.querySelector("#film-state");
const challenge = dialog.querySelector(".challenge");
let active;

function release() {
  if (!active) return;
  active.controller.abort();
  clearTimeout(active.timer);
  cancelAnimationFrame(active.frame);
  active.screen.remove();
  active = undefined;
}

function failed(run) {
  if (run !== active) return;
  release();
  update();
  dialog.dataset.state = "failed";
  playbackState.textContent = "加载失败";
  note.textContent = navigator.gpu
    ? "无法播放这段回放，请重试。"
    : "请使用支持 WebGPU 的浏览器观看。";
}

function clock(tick, hz) {
  const tenths = Math.round((10 * tick) / hz);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")}.${tenths % 10}`;
}

function update(state) {
  const tick = state?.tick ?? 0;
  const endTick = state?.replay.endTick ?? 0;
  progress.max = endTick || 1;
  progress.value = tick;
  progress.title = `第 ${tick} / ${endTick} 步`;
  progress.setAttribute("aria-valuetext", progress.title);
  elapsed.textContent = clock(tick, state?.hz ?? 1);
  duration.textContent = clock(endTick, state?.hz ?? 1);
  const playing = state && !state.paused;
  const finished = state && !state.replay.active;
  const phase = !state ? "loading" : finished ? "ended" : playing ? "playing" : "paused";
  if (dialog.dataset.state === phase) return;
  dialog.dataset.state = phase;
  playbackState.textContent = finished
    ? "回放结束"
    : phase === "paused"
      ? "已暂停"
      : playing
        ? "回放中"
        : "加载中";
  const label = playing ? "暂停" : "播放";
  toggle.setAttribute("aria-label", label);
  toggle.title = `${label} (空格)`;
  toggle.disabled = step.disabled = !state || finished;
  again.disabled = !state;
  note.textContent = state ? "" : `正在加载《${film.textContent}》…`;
}

async function invoke(run, id, args = {}) {
  const signal = run.controller.signal;
  signal.throwIfAborted();
  const result = await run.agent.invoke(id, args);
  signal.throwIfAborted();
  if (!result.ok || result.value.lastError || !result.value.replay) throw Error("Playback stopped");
  return result.value;
}

function present(run, state) {
  if (active !== run) return;
  run.state = state;
  update(state);
  clearTimeout(run.timer);
  // The scene advances on its own clock. Poll only to display completed ticks.
  if (!state.paused) run.timer = setTimeout(() => command("status"), 80);
}

function command(action) {
  const run = active;
  if (!run?.state) return;
  run.pending = run.pending
    .then(async () => {
      if (active !== run || !run.state.replay.active) return;
      clearTimeout(run.timer);
      if (action === "toggle") action = run.state.paused ? "resume" : "pause";
      if (action === "step" && !run.state.paused) {
        const latest = await invoke(run, "game.pause");
        if (!latest.replay.active) return present(run, latest);
      }
      present(run, await invoke(run, `game.${action}`));
    })
    .catch(() => failed(run));
}

async function attach(run, id) {
  const signal = run.controller.signal;
  const response = await fetch(`./replays/${id}.json`, { signal, mode: "same-origin" });
  if (!response.ok) throw Error("Missing replay");
  const tape = await response.json();
  while (run.screen.contentDocument?.documentElement?.dataset.ready !== "true") {
    signal.throwIfAborted();
    const message = run.screen.contentDocument?.querySelector("output")?.textContent;
    if (/启动失败|无法启动|载入失败/.test(message)) throw Error("Scene unavailable");
    await new Promise((resolve) => {
      run.frame = requestAnimationFrame(resolve);
    });
  }
  signal.throwIfAborted();
  run.agent = run.screen.contentWindow.crystal;
  const state = await invoke(run, "replay.play", { tape, mode: "load" });
  clearTimeout(run.timer);
  present(run, state.replay.active ? await invoke(run, "game.resume") : state);
}

function restart() {
  release();
  update();
  const id = dialog.dataset.scene;
  const screen = document.createElement("iframe");
  screen.title = film.textContent;
  screen.inert = true;
  screen.tabIndex = -1;
  screen.src = `./${id}/?paused`;
  const run = { screen, controller: new AbortController(), pending: Promise.resolve() };
  active = run;
  run.timer = setTimeout(() => failed(run), 30000);
  stage.append(screen);
  attach(run, id === "heliograph" ? choice.value : id).catch(() => failed(run));
}

function close() {
  release();
  dialog.close();
}

export function watch(id, name) {
  dialog.dataset.scene = id;
  dialog.setAttribute("aria-label", `${name} 通关回放`);
  film.textContent = name;
  choice.hidden = id !== "heliograph";
  choice.selectedIndex = 0;
  challenge.href = `./${id}/`;
  dialog.showModal();
  restart();
}

toggle.addEventListener("click", () => command("toggle"));
step.addEventListener("click", () => command("step"));
choice.addEventListener("change", restart);
again.addEventListener("click", restart);
dialog.querySelector(".retry").addEventListener("click", restart);
exit.addEventListener("click", close);
dialog.addEventListener("cancel", close);
dialog.addEventListener("close", () => {
  if (!dialog.open) release();
});
window.addEventListener("pagehide", close);
document.addEventListener("keydown", (event) => {
  if (!dialog.open || event.target === choice) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!["Space", "ArrowRight", "KeyR"].includes(event.code)) return;
  event.preventDefault();
  if (event.repeat) return;
  if (event.code === "KeyR" || (event.code === "Space" && dialog.dataset.state === "ended"))
    restart();
  else command(event.code === "ArrowRight" ? "step" : "toggle");
});
