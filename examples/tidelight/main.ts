import { createEngine, type Engine, operation, schema as s } from "@crystal/engine";
import { UI } from "@crystal/ui";
import { bindInput } from "./input.ts";
import { arena, dive, type Input, type Snapshot } from "./play.ts";
import { presentation } from "./render.ts";
import { viewport } from "./view.ts";

function operations(engine: Engine<Input>, status: () => Snapshot) {
  const direction = s.number({ minimum: -1, maximum: 1 });
  const action = (type: "dash" | "pause" | "restart", summary: string) =>
    operation({
      id: `tide.${type}`,
      permission: "write",
      summary,
      input: s.object({}),
      run: () => engine.send({ type }),
    });
  return [
    operation({
      id: "tide.status",
      summary: "Inspect the otter, remaining star shells, jellyfish and reef progress",
      permission: "read",
      input: s.object({}),
      run: status,
    }),
    operation({
      id: "tide.swim",
      summary: "Set the swim direction in world axes. Send two zeros to coast to a stop.",
      permission: "write",
      input: s.object({ x: direction, y: direction }),
      run: ({ x, y }) => engine.send({ type: "swim", x, y }),
    }),
    operation({
      id: "tide.aim",
      summary: "Swim toward a point in the reef. Units match tide.status.",
      permission: "write",
      input: s.object({
        x: s.number({ minimum: 0, maximum: arena.width }),
        y: s.number({ minimum: 0, maximum: arena.height }),
      }),
      run: ({ x, y }) => engine.send({ type: "aim", x, y }),
    }),
    action("dash", "Dash through jellyfish while briefly protected"),
    action("pause", "Toggle the in-game pause screen"),
    action("restart", "Return to the first reef with three hearts"),
  ];
}

async function open(canvas: HTMLCanvasElement) {
  for (let attempt = 0; ; attempt++) {
    await new Promise(requestAnimationFrame);
    try {
      return await createEngine<Input>(canvas, { hz: 60, seed: 11 });
    } catch (error) {
      if (attempt || !(error instanceof Error) || !error.message.includes("adapter")) throw error;
    }
  }
}

async function launch() {
  const canvas = document.querySelector("canvas");
  const home = document.querySelector("a");
  if (!canvas || !home) throw new Error("Missing game surface.");
  const engine = await open(canvas);
  const scene = dive(engine.world);
  const ui = new UI();
  const visuals = presentation(engine.surface.device, engine.surface.format, ui);
  let view = viewport(innerWidth, innerHeight);
  const input = bindInput(canvas, engine, ui, () => view);
  const resize = () => {
    view = viewport(innerWidth, innerHeight);
    engine.resize(innerWidth, innerHeight, Math.min(2, devicePixelRatio));
    visuals.resize(view, home);
  };
  resize();
  engine.use({
    ...scene,
    operations: operations(engine, scene.status),
    draw: (frame) => visuals.draw(frame, scene.status()),
    dispose: () => {
      input.abort();
      visuals.destroy();
    },
  });
  window.addEventListener(
    "resize",
    () => {
      resize();
      if (engine.inspect().paused) void engine.render();
    },
    { signal: input.signal },
  );
  window.addEventListener(
    "pagehide",
    (event) => {
      if (!event.persisted) void engine.dispose();
    },
    { signal: input.signal },
  );
  Object.assign(window, { crystal: engine.connect(["read", "debug", "write"]) });
  await engine.render();
  if (!new URLSearchParams(location.search).has("paused")) engine.start();
  document.documentElement.dataset.ready = "true";
}
launch().catch((error) => {
  const output = document.querySelector("output");
  if (output) output.value = "无法启动潮光。请在支持 WebGPU 的浏览器中使用安全连接打开。";
  console.error(error);
});
