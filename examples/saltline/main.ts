import { createEngine, type Engine } from "@crystal/engine";
import { createPhysicsWorker, physicsSystem } from "@crystal/physics";
import type { Resolution } from "@crystal/scenery/stage";
import { createRaceAudio } from "./audio/index.ts";
import { raceOperations } from "./commands.ts";
import { controls } from "./controls.ts";
import { createHud } from "./hud/index.ts";
import { driving, type RaceInput, startGrid } from "./race.ts";
import { createScene } from "./scene.ts";

function progress(value: number) {
  const meter = document.querySelector("progress"),
    output = document.querySelector("output");
  if (meter) meter.value = Math.round(100 * value);
  if (output) output.value = `正在装载赛道　${Math.round(value * 100)}%`;
}
async function install(
  engine: Engine<RaceInput>,
  canvas: HTMLCanvasElement,
  resolution: Resolution,
  blur: boolean,
) {
  const grid = startGrid(engine.world);
  const solver = await createPhysicsWorker(new URL("./physics-worker.js", import.meta.url), {
    ...grid.physics,
    memory: engine.resources,
  });
  engine.use(physicsSystem(solver)).use(driving);
  const audio = createRaceAudio(engine);
  engine.use(audio);
  const scene = await createScene(engine, resolution, progress, blur);
  engine.use({
    name: "saltline.scenery",
    systems: scene.systems,
    requires: ["saltline.race"],
    operations: [...raceOperations(engine, scene.stats), ...scene.operations],
    dispose: scene.destroy,
  });
  const { device, format } = engine.surface;
  const hud = createHud(device, format, engine.resources);
  const menu = { paused: false, touch: matchMedia("(pointer: coarse)").matches };
  const link = document.querySelector("a");
  engine.use({
    name: "saltline.view",
    systems: [],
    requires: ["saltline.scenery", "saltline.race", "saltline.audio"],
    draw(frame) {
      const state = scene.draw(frame);
      const s = state.session;
      const visible = menu.paused || (s.hud && (s.phase === "showcase" || s.phase === "finish"));
      audio.paused(menu.paused);
      audio.visible(visible);
      if (link) link.hidden = !visible;
      hud.draw(frame.encoder, frame.view, frame.width, frame.height, { ...state, ...menu });
    },
    dispose: hud.destroy,
  });
  engine.use(controls(engine, canvas, hud.hit, menu));
}
async function main() {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("No game surface");
  const params = new URLSearchParams(location.search);
  const engine = await createEngine<RaceInput>(canvas, {
    hz: 60,
    seed: 317,
    maxSteps: 8,
    gpuTiming: params.has("gpuTiming"),
    memory: { ram: 512 * 1024 ** 2, vram: 1700 * 1024 ** 2 },
  });
  const resize = () => {
    engine.resize(innerWidth, innerHeight, Math.min(2, devicePixelRatio));
    if (document.documentElement.dataset.ready && engine.inspect().paused) void engine.render();
  };
  try {
    resize();
    const level = params.get("resolution");
    await install(
      engine,
      canvas,
      level === "quality" || level === "balanced" || level === "performance" ? level : "native",
      params.get("motion") !== "off",
    );
    await engine.render();
    Object.assign(window, { crystal: engine.connect(["read", "write", "debug"]) });
    document.documentElement.dataset.ready = "true";
    if (!params.has("paused")) engine.start();
    window.addEventListener("resize", resize);
    window.addEventListener("pagehide", (e) => {
      if (e.persisted) return;
      window.removeEventListener("resize", resize);
      void engine.dispose();
    });
  } catch (error) {
    await engine.dispose();
    throw error;
  }
}

main().catch((error) => {
  const output = document.querySelector("output");
  if (output) output.value = "载入失败。请使用支持 WebGPU 的浏览器并检查本地游戏素材。";
  document.querySelector("progress")?.remove();
  console.error(error);
});
