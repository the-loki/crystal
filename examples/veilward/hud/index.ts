import { SpriteBatch, SpriteTextures } from "@crystal/2d";
import { TextAtlas } from "@crystal/2d/ui";
import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import { type Button, controls, type HudState, hit, radius, viewport } from "./layout.ts";
import { Paint } from "./paint.ts";
import { compose } from "./screens.ts";

export { type HudAction, type HudState, stickRadius, wardRank } from "./layout.ts";

export function createWardHud(device: GPUDevice, format: GPUTextureFormat, memory?: Memory) {
  const batch = new SpriteBatch(device, format, "linear", memory);
  const textures = new SpriteTextures(device, memory);
  let text: Optional<TextAtlas>,
    dropped = false;
  let targets: Button[] = [],
    scale = 1;
  function destroy() {
    if (dropped) return;
    dropped = true;
    targets = [];
    batch.destroy();
    text?.destroy();
    textures.destroy();
  }
  try {
    text = new TextAtlas(device, 1280, 2, memory);
    const p = new Paint(batch, textures, text);
    function draw(
      encoder: GPUCommandEncoder,
      target: GPUTextureView,
      width: number,
      height: number,
      state: HudState,
    ) {
      if (dropped) throw Error("Veilward HUD was destroyed");
      const v = viewport(width, height, state.touch);
      scale = v.scale;
      targets = controls(v, state);
      p.begin(state.paused ? "pause" : state.phase);
      compose(p, v, state, targets);
      if (!p.list.length) return { sprites: 0, drawCalls: 0 };
      return batch.render(encoder, target, v.w, v.h, p.list);
    }
    return {
      draw,
      hit: (x: number, y: number) => hit(targets, x, y, scale),
      get stickRadius() {
        return radius * scale;
      },
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
