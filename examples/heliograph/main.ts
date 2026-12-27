import type { Engine } from "@crystal/engine";
import { mount, type Screen } from "@crystal/scenery/mount";
import { createFlightAudio } from "./audio/index.ts";
import { controls } from "./controls.ts";
import { createHud } from "./hud/index.ts";
import { installScene } from "./scene.ts";
import type { SurveyInput } from "./survey/index.ts";

async function install(engine: Engine<SurveyInput>, screen: Screen) {
  const scene = await installScene(engine, screen);
  const audio = createFlightAudio(engine, scene.reliefAt);
  engine.use(audio);
  const hud = createHud(
    engine.surface.device,
    engine.surface.format,
    engine.resources,
    scene.heightAt,
    scene.reliefAt,
  );
  const menu = { paused: false, touch: matchMedia("(pointer: coarse)").matches };
  const link = document.querySelector("a");
  engine.use({
    name: "heliograph.view",
    requires: ["heliograph.route", "partition"],
    systems: [],
    operations: hud.operations,
    dispose: hud.destroy,
    draw(frame) {
      const state = scene.draw(frame);
      hud.draw(frame, { ...state, ...menu });
      const { phase, hud: visible } = state.session;
      const show =
        menu.paused ||
        (visible &&
          !state.session.map &&
          !state.session.scope &&
          !state.session.tour &&
          (phase === "dock" || phase === "report"));
      if (link) link.hidden = !show;
      audio.visible(show);
      audio.paused(menu.paused);
    },
  });
  engine.use(controls(engine, screen.canvas, hud, menu));
  screen.progress(1);
}
mount(73021, "正在校准观测阵列", install);
