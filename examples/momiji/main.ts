import { createParticles } from "@crystal/effects";
import { createEngine } from "@crystal/engine";
import { bind, fitSurface } from "./controls.ts";
import { interfaceLayer } from "./hud.ts";
import { operations } from "./operations.ts";
import { type Input, pilgrimage } from "./play.ts";
import { scenery } from "./scene.ts";
import { sounds } from "./sounds.ts";

async function start() {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("No surface");
  const options = new URLSearchParams(location.search);
  const engine = await createEngine<Input>(canvas, {
    seed: 51,
    gpuTiming: options.has("gpuTiming"),
  });
  fitSurface(engine);
  const round = pilgrimage(engine.world, options.get("occlusion") === "1");
  const fx = createParticles<Input>(2048, 818, engine.resources);
  const garden = scenery(engine, round.status, fx.pool, options);
  const hud = interfaceLayer(engine);
  const controls = bind(engine, canvas, hud.ui, round.status);
  const audio = sounds(engine, round.status);
  engine
    .use(round)
    .use(fx)
    .use({
      name: "garden",
      systems: [...garden.zones.systems, audio.system],
      draw(frame) {
        garden.draw(frame);
        hud.draw(frame, round.status());
        audio.visible(!round.status().photo);
      },
      dispose() {
        controls.abort();
        hud.destroy();
        garden.dispose();
        return audio.dispose();
      },
      operations: [...operations(engine, round, garden), ...audio.operations],
    });
  Object.assign(window, { crystal: engine.connect(["read", "debug", "write"]) });
  await garden.warmup(canvas.width, canvas.height);
  await engine.render();
  if (!options.has("paused")) engine.start();
  document.documentElement.dataset.ready = "true";
}
start().catch((error) => {
  const message = document.querySelector("output");
  if (message)
    message.value = "千灯山启动失败。请使用支持 WebGPU 的浏览器并通过 HTTPS 或本机服务打开。";
  console.error(error);
});
