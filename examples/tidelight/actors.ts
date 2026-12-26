import type { Color, Sprite } from "@crystal/2d";
import { randomStream } from "@crystal/engine";
import type { Art } from "./fauna.ts";
import { type Tile, tau } from "./paint.ts";
import type { Snapshot } from "./play.ts";
import type { View } from "./view.ts";

export function sticker(
  texture: GPUTexture,
  tile: Tile,
  x: number,
  y: number,
  scale: number,
  back = false,
): Sprite {
  const width = tile.width * scale,
    height = tile.height * scale;
  const sprite: Sprite = {
    texture,
    source: tile.source,
    x: x - width * 0.5,
    y: y - height * 0.5,
    width,
    height,
  };
  if (back) sprite.transform = [-1, 0, 0, 1, 2 * x, 0];
  return sprite;
}

function pose(tiles: Tile[], phase: number) {
  return tiles[Math.floor(phase * tiles.length) % tiles.length];
}

export function life(art: Art) {
  const r = randomStream(181);
  const bubbles = Array.from({ length: 66 }, () => ({
    x: r(),
    y: r(),
    speed: 0.02 + r() * 0.058,
    scale: 0.06 + r() ** 4 * 0.68,
  }));
  const groups = Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: i > 2 ? 6 : 12 }, () => ({
      x: r() * 0.142,
      y: r() * 0.092,
      k: r() * 0.385 + 0.19,
    })),
  );
  const { texture } = art;
  function distant(sprites: Sprite[], view: View, t: number) {
    const { width, height, unit } = view;
    const manta = sticker(
      texture,
      pose(art.manta, t * 0.63),
      width * (((0.17 + t * 0.018) % 1.4) - 0.15),
      height * 0.23,
      0.73 * unit,
    );
    manta.opacity = 0.27;
    sprites.push(manta);
    for (const [i, group] of groups.entries()) {
      const side = i % 2 === 0 ? 1 : -1;
      const start = [0.36, 0.98, 0.8, 0.39, 0.99][i];
      const rise = [0.25, 0.307, 0.62, 0.72, 0.188][i];
      const offset = ((start + t * (0.014 + i * 0.005)) % 1.4) - 0.22;
      for (const fish of group) {
        const x = width * (side > 0 ? offset + fish.x : 1 - offset - fish.x);
        const y = height * (rise + fish.y + 0.027 * Math.sin(t * 1.25 + fish.x * 16 + i));
        const tile = art.shoal[i < 3 ? 0 : i - 2];
        const size = view.portrait ? Math.min(unit, width / 610) : unit;
        const sprite = sticker(
          texture,
          tile,
          x,
          y,
          size * fish.k * (i < 3 ? 0.74 : 1.04),
          side < 0,
        );
        sprite.opacity = i < 3 ? 0.36 : 0.69;
        sprite.rotation = 0.12 * Math.cos(t * 1.25 + fish.x * 16 + i);
        sprites.push(sprite);
      }
    }
    for (const b of bubbles) {
      const x = b.x * width + unit * 17 * Math.sin(b.x * 128 + t * 1.38);
      const y = height * (1.07 - ((b.y + t * b.speed) % 1.14));
      const sprite = sticker(texture, art.orb, x, y, unit * b.scale);
      sprite.opacity = 0.25 + b.scale * 0.34;
      sprites.push(sprite);
    }
  }
  return distant;
}

const gold: Color = [1, 0.78, 0.13, 0.68];
const violet: Color = [0.96, 0.15, 0.97, 0.41];
const ice: Color = [0.4, 1, 1, 0.69];

export function actors(sprites: Sprite[], art: Art, view: View, state: Snapshot) {
  const { project, scale, axes } = view;
  const { time: t, player } = state;
  function place(tile: Tile, x: number, y: number, k: number, flip = false) {
    const sprite = sticker(art.texture, tile, x, y, k * scale, flip);
    sprites.push(sprite);
    return sprite;
  }
  for (const [i, shell] of state.shells.entries()) {
    const { x, y } = project(shell);
    const wave = Math.sin(t * 2.5 + i * 12.3);
    const rise = wave * 6 * scale;
    place(art.light, x, y + rise, 1.38 + wave * 0.18).color = gold;
    const item = place(art.shell, x, y + rise, 0.87);
    item.rotation = 0.16 * Math.cos(t * 2.2 + i * 5);
    for (let j = 0; j < 3; j++) {
      const a = t * 0.88 + (j * tau) / 3 + i;
      const flash = 0.35 + 0.26 * Math.sin(a * 3.4 + j * 2);
      place(art.flare, x + Math.cos(a) * 38 * scale, y + Math.sin(a) * 39 * scale, flash);
    }
  }
  for (const jelly of state.hazards) {
    const { x, y } = project(jelly);
    const phase = t * 0.75 + jelly.slot * 0.52;
    place(art.light, x, y, 1.54).color = violet;
    const enemy = place(pose(art.medusa, phase), x, y + 13 * scale, 0.92);
    enemy.rotation = 0.13 * Math.sin(phase * 3);
  }
  const p = project(player);
  const v = axes(player.vx, player.vy);
  const facing = axes(player.headingX, player.headingY).x < 0 ? -1 : 1;
  const speed = Math.hypot(v.x, v.y);
  const tilt = (v.y / (585 + speed)) * 1.34;
  const x = p.x - facing * scale * 13;
  const y = p.y + Math.sin(t * 2.73) * 5 * scale;
  if (player.following && Math.hypot(player.ax - player.x, player.ay - player.y) > 55) {
    const target = project({ x: player.ax, y: player.ay });
    place(art.orb, target.x, target.y, 0.64 + 0.17 * Math.sin(t * 9)).opacity = 0.69;
  }
  for (let i = 0; i < 7; i++) {
    const age = (t * 0.62 + i / 7) % 1;
    const bx = x - scale * (facing * (38 + age * 61) + v.x * age * 0.21 + Math.sin(t * 4 + i) * 10);
    const by = y - scale * (34 + age * 88 + v.y * age * 0.19 + Math.cos(t + i * 2) * 14);
    place(art.orb, bx, by, 0.18 + 0.42 * age).opacity = (1 - age) * 0.92;
  }
  const diver = t % 4.2 > 4.04 ? art.blink : pose(art.swimmer, t * 1.16);
  if (player.dash > 0) {
    for (let i = 3; i > 0; i--) {
      const ghost = place(
        diver,
        x - v.x * i * 0.055 * scale,
        y - v.y * i * 0.055 * scale,
        0.92 - i * 0.05,
        facing < 0,
      );
      ghost.opacity = 0.52 - i * 0.14;
      ghost.rotation = tilt;
    }
  }
  if (player.shield > 0) {
    place(art.light, x, y, 2.04).color = ice;
    place(art.orb, x, y, 5.05).opacity = 0.75 + Math.sin(t * 27) * 0.24;
  }
  const hero = place(diver, x, y, 0.91, facing < 0);
  hero.rotation = tilt + 0.052 * Math.cos(t * 2);
  for (const fx of state.bursts) {
    const { x, y } = project(fx);
    const bloom = fx.age / 0.75;
    const glow = place(art.light, x, y, 1 + bloom * 1.7);
    glow.opacity = 1 - bloom;
    glow.color = fx.kind === "dash" ? ice : fx.kind === "shell" ? gold : violet;
    for (let i = 0; i < 15; i++) {
      const a = (i * tau) / 15;
      const dist = scale * (12 + Math.sqrt(bloom) * (75 + 28 * Math.sin(i * 13.2)));
      const sprite = place(
        fx.kind === "dash" ? art.orb : art.flare,
        x + Math.cos(a) * dist,
        y + Math.sin(a) * dist,
        0.66 - bloom * 0.53,
      );
      sprite.opacity = 1 - bloom;
      if (fx.kind === "hit") sprite.color = [1, 0.24, 0.24, 1];
    }
  }
}
