import { UI } from "@crystal/2d/ui";
import {
  createEngine,
  type Engine,
  operation,
  replayOperations,
  schema as s,
} from "@crystal/engine";
import { bindInput } from "./input.ts";
import { arena, dive, type Input, type Snapshot } from "./play.ts";
import { presentation } from "./render.ts";
import { sounds } from "./sounds.ts";
import { viewport } from "./view.ts";

function operations(engine: Engine<Input>, status: () => Snapshot) {
  const direction = s.number({ minimum: -1, maximum: 1 });
  const swim = { x: direction, y: direction };
  const aim = {
    x: s.number({ minimum: 0, maximum: arena.width }),
    y: s.number({ minimum: 0, maximum: arena.height }),
  };
  const action = (type: "dash" | "pause" | "restart", summary: string) =>
    operation({
      id: `tide.${type}`,
      permission: "write",
      summary,
      input: s.object({}),
      run: () => engine.send({ type }),
    });
  return [
    ...replayOperations(engine, {
      scene: "tidelight/v1",
      input: s.anyOf([
        s.object({ type: s.enum(["swim"]), ...swim }),
        s.object({ type: s.enum(["aim"]), ...aim }),
        s.object({ type: s.enum(["dash", "pause", "restart"]) }),
      ]),
    }),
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
      input: s.object(swim),
      run: ({ x, y }) => engine.send({ type: "swim", x, y }),
    }),
    operation({
      id: "tide.aim",
      summary: "Swim toward a point in the reef. Units match tide.status.",
      permission: "write",
      input: s.object(aim),
      run: ({ x, y }) => engine.send({ type: "aim", x, y }),
    }),
    action("dash", "Dash through jellyfish while briefly protected"),
    action("pause", "Toggle the in-game pause screen"),
    action("restart", "Return to the first reef with three hearts"),
  ];
}

async function launch() {
  const canvas = document.querySelector("canvas");
  const home = document.querySelector("a");
  if (!canvas || !home) throw new Error("Missing game surface.");
  const query = new URLSearchParams(location.search);
  const engine = await createEngine<Input>(canvas, {
    hz: 60,
    seed: 11,
    gpuTiming: query.has("gpuTiming"),
  });
  try {
    const scene = dive(engine.world);
    const ui = new UI();
    const visuals = presentation(
      engine.surface.device,
      engine.surface.format,
      ui,
      engine.resources,
    );
    let view = viewport(innerWidth, innerHeight);
    const input = bindInput(canvas, engine, ui, () => view);
    const audio = sounds(engine);
    const resize = () => {
      view = viewport(innerWidth, innerHeight);
      engine.resize(innerWidth, innerHeight, Math.min(2, devicePixelRatio));
      visuals.resize(view, home);
    };
    engine.use({
      ...scene,
      systems: [...scene.systems, audio.system],
      operations: [...operations(engine, scene.status), ...audio.operations],
      draw: (frame) => visuals.draw(frame, scene.status()),
      dispose: () => {
        input.abort();
        visuals.destroy();
        return audio.dispose();
      },
    });
    resize();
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
    if (!query.has("paused")) engine.start();
    document.documentElement.dataset.ready = "true";
  } catch (error) {
    await engine.dispose();
    throw error;
  }
}
launch().catch((error) => {
  const output = document.querySelector("output");
  if (output) output.value = "无法启动潮光。请在支持 WebGPU 的浏览器中使用安全连接打开。";
  console.error(error);
});
