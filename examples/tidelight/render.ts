import { type Sprite, SpriteBatch } from "@crystal/2d";
import type { Frame } from "@crystal/engine";
import type { UI } from "@crystal/ui";
import { actors, life } from "./actors.ts";
import { artwork } from "./fauna.ts";
import { hud } from "./hud.ts";
import { current, water } from "./ocean.ts";
import type { Snapshot } from "./play.ts";
import { reef, tide } from "./reef.ts";
import type { View } from "./view.ts";

export function presentation(device: GPUDevice, format: GPUTextureFormat, ui: UI) {
  const batch = new SpriteBatch(device, format);
  const material = batch.material(current);
  const bg = water(device, 1920, 1200);
  const art = artwork(device);
  const distant = life(art);
  const overlay = hud(device, ui, art);
  let view: View;
  let garden: GPUTexture;
  const sway = batch.material(tide);
  function resize(v: View, home: HTMLAnchorElement) {
    view = v;
    overlay.resize(v, home);
    garden?.destroy();
    garden = reef(device, view);
  }
  function draw(frame: Frame, state: Snapshot) {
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
      art.texture.destroy();
      garden.destroy();
      bg.destroy();
      batch.destroy();
    },
  };
}
