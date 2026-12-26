import { createEngine, type Engine } from "@crystal/engine";
import type { GeometryMode } from "./index.ts";
import type { Resolution } from "./stage.ts";

export interface Screen {
  canvas: HTMLCanvasElement;
  resolution: Resolution;
  blur: boolean;
  geometry: GeometryMode;
  progress: (fraction: number) => void;
}
async function main<Input>(
  seed: number,
  label: string,
  install: (engine: Engine<Input>, screen: Screen) => Promise<void>,
) {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("No game surface");
  const params = new URLSearchParams(location.search);
  const engine = await createEngine<Input>(canvas, {
    hz: 60,
    seed,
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
    const mode = params.get("geometry");
    const level = params.get("resolution");
    await install(engine, {
      canvas,
      geometry: mode === "classic" || mode === "full" ? mode : "virtual",
      resolution:
        level === "quality" || level === "balanced" || level === "performance" ? level : "native",
      blur: params.get("motion") !== "off",
      progress(value: number) {
        const meter = document.querySelector("progress"),
          output = document.querySelector("output");
        const percent = Math.round(value * 100);
        if (meter) meter.value = percent;
        if (output) output.value = `${label}　${percent}%`;
      },
    });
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

export function mount<Input>(
  seed: number,
  label: string,
  install: (engine: Engine<Input>, screen: Screen) => Promise<void>,
) {
  void main(seed, label, install).catch((error) => {
    const output = document.querySelector("output");
    if (output) output.value = "载入失败。请使用支持 WebGPU 的浏览器并检查本地游戏素材。";
    document.querySelector("progress")?.remove();
    console.error(error);
  });
}
