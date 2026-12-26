import type { Engine } from "@crystal/engine";
import { mount, type Screen } from "@crystal/scenery/mount";
import { controls } from "./controls.ts";
import { createHud } from "./hud/index.ts";
import { installScene } from "./scene.ts";
import type { SurveyInput } from "./survey/index.ts";

async function install(engine: Engine<SurveyInput>, screen: Screen) {
  const scene = await installScene(engine, screen);
  const hud = createHud(
    engine.surface.device,
    engine.surface.format,
    engine.resources,
    scene.heightAt,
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
      if (link)
        link.hidden = !(
          menu.paused ||
          (visible && !state.session.map && (phase === "dock" || phase === "report"))
        );
    },
  });
  engine.use(controls(engine, screen.canvas, hud, menu));
  screen.progress(1);
}
mount(73021, "正在校准观测阵列", install);
