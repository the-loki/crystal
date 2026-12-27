import { type Sprite, SpriteBatch, SpriteTextures } from "@crystal/2d";
import type { UI } from "@crystal/2d/ui";
import { BudgetError, type Frame, type Memory, type Optional } from "@crystal/engine";
import { actors, life } from "./actors.ts";
import { artwork } from "./fauna.ts";
import { hud } from "./hud.ts";
import { current, water } from "./ocean.ts";
import type { Snapshot } from "./play.ts";
import { reef, tide } from "./reef.ts";
import type { View } from "./view.ts";

export function presentation(device: GPUDevice, format: GPUTextureFormat, ui: UI, memory: Memory) {
  const batch = new SpriteBatch(device, format, "linear", memory);
  const textures = new SpriteTextures(device, memory);
  try {
    const material = batch.material(current);
    const bg = water(textures, 1920, 1200);
    const art = artwork(textures);
    const distant = life(art);
    const sway = batch.material(tide);
    const overlay = hud(device, ui, art, textures, memory);
    let view: View;
    let garden: Optional<GPUTexture>;
    let painted: Optional<View>;
    function resize(v: View, home: HTMLAnchorElement) {
      view = v;
      overlay.resize(v, home);
      if (painted?.width === v.width && painted.height === v.height) return;
      try {
        const next = reef(textures, view);
        if (garden) textures.release(garden);
        garden = next;
        painted = v;
      } catch (error) {
        // If both sizes cannot coexist, keep drawing the existing reef scaled to the new view.
        if (!garden || !(error instanceof BudgetError)) throw error;
      }
    }
    function draw(frame: Frame, state: Snapshot) {
      if (!garden) throw Error("Missing reef");
      const { width, height } = view;
      const drift = Math.min(1, (state.time - state.entered) * 1.5);
      const twilight = state.stage === 2 ? drift : state.stage === 3 ? 1 - drift : 0;
      const data = [state.time, twilight, state.stage === 3 ? drift : 0, 0] as const;
      const sprites: Sprite[] = [{ x: 0, y: 0, width, height, texture: bg, material, data }];
      distant(sprites, view, state.time);
      sprites.push({ x: 0, y: 0, width, height, texture: garden, material: sway, data });
      actors(sprites, art, view, state);
      overlay.draw(sprites, state);
      batch.render(frame.encoder, frame.view, width, height, sprites, {
        clear: [0.03, 0.22, 0.3, 1],
      });
    }
    return {
      draw,
      resize,
      destroy: () => {
        overlay.destroy();
        textures.destroy();
        batch.destroy();
      },
    };
  } catch (error) {
    textures.destroy();
    batch.destroy();
    throw error;
  }
}
