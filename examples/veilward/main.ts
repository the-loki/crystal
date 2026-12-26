import { abilitySystem } from "@crystal/abilities";
import type { Engine } from "@crystal/engine";
import { mount, type Screen } from "@crystal/scenery/mount";
import { createWardAudio } from "./audio/index.ts";
import { finishing } from "./cast.ts";
import { battle, startWard } from "./combat/index.ts";
import { mix, wardOperations } from "./commands.ts";
import type { Menu } from "./controls/bindings.ts";
import { controls, type WardInput } from "./controls/index.ts";
import { display } from "./display.ts";
import { createWardHud } from "./hud/index.ts";
import { createScene } from "./scene.ts";

async function install(engine: Engine<WardInput>, { resolution, blur, canvas, progress }: Screen) {
  const session = startWard(engine.world);
  engine.use(abilitySystem<WardInput>(() => undefined)).use(battle);
  const scene = await createScene(engine, resolution, blur, progress);
  engine.use({
    name: "veilward.scenery",
    requires: ["veilward.battle"],
    systems: [{ phase: "late", run: scene.step }],
    operations: [...wardOperations(engine, scene.stats), ...scene.operations],
    dispose: scene.destroy,
  });
  const audio = createWardAudio<WardInput>(engine, mix);
  engine.use(audio);
  const { device, format } = engine.surface;
  const hud = createWardHud(device, format, engine.resources);
  const menu: Menu = {
    paused: false,
    touch: matchMedia("(pointer: coarse)").matches,
    phase: session.phase,
  };
  const back = document.querySelector("a");
  engine.use({
    name: "veilward.view",
    systems: [],
    requires: ["veilward.scenery", "veilward.audio"],
    draw(frame) {
      const { heads, camera, time } = scene.draw(frame);
      const { encoder, view, width, height } = frame;
      const visible =
        menu.paused || (session.hud && session.phase !== "play" && !finishing(session));
      if (back) back.hidden = !visible;
      audio.paused(menu.paused);
      audio.visible(visible);
      menu.phase = session.phase;
      if (finishing(session) && !menu.paused) return;
      hud.draw(
        encoder,
        view,
        width,
        height,
        display(engine.world, heads, camera.viewProjection, width, height, time, menu),
      );
    },
    dispose: hud.destroy,
  });
  engine.use(controls(engine, canvas, hud, menu));
}
mount(47, "正在点亮时轮", install);
