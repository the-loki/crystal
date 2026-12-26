import { createParticles, ParticleRenderer } from "@crystal/effects";
import {
  createEngine,
  type Engine,
  operation,
  replayOperations,
  schema as s,
} from "@crystal/engine";
import { createPhysicsWorker, physicsSystem } from "@crystal/physics";
import { assets } from "./art.ts";
import { controls } from "./controls.ts";
import { gameRules, type Input, keys, status } from "./game.ts";
import { display } from "./hud.ts";
import { scene } from "./scene.ts";
import { sounds } from "./sounds.ts";
import { buildTable, hz } from "./table.ts";

function operations(engine: Engine<Input>) {
  const input = s.object({ key: s.enum(keys), down: s.boolean() });
  return [
    ...replayOperations(engine, { scene: "pinball/v2", input }),
    operation({
      id: "pinball.state",
      summary:
        "Inspect points, balls, charge, flippers and position. Win at 5,000 points with a flipper return (returned).",
      permission: "read",
      input: s.object({}),
      run: () => status(engine.world),
    }),
    operation({
      id: "pinball.input",
      summary: "Hold or release a pinball control on the next step",
      permission: "write",
      input,
      run: (input) => engine.send(input),
    }),
  ];
}

function presentation(engine: Engine<Input>) {
  const { device, format } = engine.surface;
  const fx = createParticles<Input>(512, 76, engine.resources);
  engine.use(fx);
  const art = assets(device, format, engine.resources);
  try {
    const sparks = art.own(new ParticleRenderer(device, format, 512, engine.resources));
    const table = scene(art, engine.world);
    const hud = display(art, engine.world);
    const audio = sounds(engine);
    engine.use({
      name: "matsuri",
      systems: [audio.system],
      operations: [...operations(engine), ...audio.operations],
      draw(frame) {
        const matrix = table.draw(frame);
        const { encoder, view, width, height } = frame;
        sparks.render(encoder, view, fx.pool, matrix, width, height);
        hud.draw(frame, matrix);
      },
      dispose() {
        art.destroy();
        return audio.dispose();
      },
    });
    return hud;
  } catch (error) {
    art.destroy();
    throw error;
  }
}

async function install(engine: Engine<Input>, canvas: HTMLCanvasElement) {
  const solver = await createPhysicsWorker(new URL("./physics-worker.js", import.meta.url), {
    ...buildTable(engine.world),
    memory: engine.resources,
  });
  engine.use(physicsSystem(solver)).use(gameRules(engine.world));
  const hud = presentation(engine);
  engine.use(controls(engine, canvas, hud.hit));
}

async function main() {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("No game surface");
  const query = new URLSearchParams(location.search);
  const engine = await createEngine<Input>(canvas, {
    hz,
    maxSteps: 12,
    seed: 76,
    gpuTiming: query.has("gpuTiming"),
  });
  try {
    await install(engine, canvas);
    expose(engine);
    if (query.has("paused")) await engine.render();
    else engine.start();
    document.documentElement.dataset.ready = "true";
  } catch (error) {
    await engine.dispose();
    throw error;
  }
}

function expose(engine: Engine<Input>) {
  function resize() {
    engine.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
    if (document.documentElement.dataset.ready && engine.inspect().paused) void engine.render();
  }
  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return;
    window.removeEventListener("resize", resize);
    void engine.dispose();
  });
  Object.assign(window, { crystal: engine.connect(["read", "debug", "write"]) });
}

main().catch((error) => {
  const output = document.querySelector("output");
  if (output) output.textContent = "无法启动弹珠台，请检查浏览器的 WebGPU 支持。";
  console.error(error);
});
