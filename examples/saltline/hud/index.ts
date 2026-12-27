import { SpriteBatch, SpriteTextures } from "@crystal/2d";
import { TextAtlas } from "@crystal/2d/ui";
import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import { map, nearby, timing } from "./course.ts";
import { callout, lights, touchControls } from "./feedback.ts";
import { instruments } from "./instruments.ts";
import { buttons, type HudState, hit, type Target, type Viewport, viewport } from "./layout.ts";
import { finish, pauseMenu, showcase } from "./menus.ts";
import { Pen } from "./pen.ts";

export type { HudAction, HudState } from "./layout.ts";

function compose(p: Pen, v: Viewport, state: HudState, controls: Target[]) {
  if (state.paused) return pauseMenu(p, v, state, controls);
  const { phase, hud } = state.session;
  if (!hud) return touchControls(p, state, controls);
  if (phase === "showcase") return showcase(p, v, state, controls[0]);
  if (phase === "finish") return finish(p, v, state, controls[0]);
  timing(p, v, state);
  map(p, v, state);
  instruments(p, v, state);
  nearby(p, v, state);
  callout(p, v, state);
  lights(p, v, state);
  if (state.touch) touchControls(p, state, controls);
}

export function createHud(device: GPUDevice, format: GPUTextureFormat, memory?: Memory) {
  const batch = new SpriteBatch(device, format, "linear", memory);
  const textures = new SpriteTextures(device, memory);
  let text: Optional<TextAtlas>,
    released = false;
  let targets: Target[] = [],
    scale = 1;
  function destroy() {
    if (released) return;
    released = true;
    targets = [];
    batch.destroy();
    text?.destroy();
    textures.destroy();
  }
  try {
    text = new TextAtlas(device, 1280, 2, memory);
    const p = new Pen(batch, textures, text);
    function draw(
      encoder: GPUCommandEncoder,
      target: GPUTextureView,
      width: number,
      height: number,
      state: HudState,
    ) {
      if (released) throw Error("HUD was released");
      const view = viewport(width, height, state.touch);
      scale = view.scale;
      targets = buttons(view, state);
      p.list.length = 0;
      compose(p, view, state, targets);
      if (!p.list.length) return { sprites: 0, drawCalls: 0 };
      return batch.render(encoder, target, view.w, view.h, p.list);
    }
    return { draw, hit: (x: number, y: number) => hit(targets, x, y, scale), destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}
