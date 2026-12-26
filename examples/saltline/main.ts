import type { Engine } from "@crystal/engine";
import { createPhysicsWorker, physicsSystem } from "@crystal/physics";
import { mount, type Screen } from "@crystal/scenery/mount";
import { createRaceAudio } from "./audio/index.ts";
import { raceOperations } from "./commands.ts";
import { controls } from "./controls.ts";
import { createHud } from "./hud/index.ts";
import { driving, type RaceInput, startGrid } from "./race.ts";
import { createScene } from "./scene.ts";

async function install(engine: Engine<RaceInput>, { canvas, resolution, blur, progress }: Screen) {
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
mount(317, "正在装载赛道", install);
