import type { SpriteTextures } from "@crystal/2d";
import { iconAtlas } from "@crystal/2d/vector";
import { courseLength, road } from "../road.ts";

export const logo = [
  ["M97 0H20L2 18V47L15 60H64V76H4L0 100H77L94 83V53L81 40H32V24H92Z", 100],
  ["M-5 100L26 0H72L104 100H72L67 82H30L25 100ZM37 59H60L50 22H47Z", 108],
  ["M0 0H30V75H80L73 100H0Z", 74],
  ["M-8 0H83V25H52V100H22V25H-8Z", 89],
  ["M0 0H30V75H79L73 100H0Z", 84],
  ["M0 0H30V100H0Z", 39],
  ["M0 0H32L65 53V0H94V100H64L29 45V100H0Z", 103],
  ["M0 0H89L83 24H30V39H78V60H30V76H86L80 100H0Z", 89],
] as const;
export function wordmark(textures: SpriteTextures) {
  return textures.paint("Saltline wordmark", 1432, 208, (ctx) => {
    ctx.fillStyle = "white";
    ctx.setTransform(2, 0, -0.418, 2, 47, 4);
    for (const [d, advance] of logo) {
      ctx.fill(new Path2D(d), "evenodd");
      ctx.translate(advance, 0);
    }
  });
}

const glyphs = {
  0: "M12 0H46L58 12V80L46 92H12L0 80V12ZM19 18V74H39V18Z",
  1: "M0 16L20 0H40V92H20V22L0 35Z",
  2: "M1 12L13 0H46L58 12V46L19 68V74H58V92H0V57L39 34V18H20V29H1Z",
  3: "M0 12L12 0H46L58 12V37L49 46L58 55V80L46 92H12L0 80V64H19V74H39V54H18V38H39V18H19V28H0Z",
  4: "M9 0H29L17 55H33V24H52V55H59V72H52V92H33V72H0V55Z",
  5: "M3 0H58V18H20L19 36H46L58 48V80L46 92H12L0 80V65H19V74H39V53H1Z",
  6: "M12 0H47L58 11V24H39V17H19V36H46L58 48V80L46 92H12L0 80V12ZM19 53V75H39V53Z",
  7: "M0 0H58V18L32 92H10L38 18H0Z",
  8: "M12 0H46L58 12V38L50 46L58 54V80L46 92H12L0 80V54L8 46L0 38V12ZM19 17V38H39V17ZM19 54V75H39V54Z",
  9: "M12 0H46L58 12V80L46 92H12L0 80V68H19V75H39V56H12L0 44V12ZM19 17V39H39V17Z",
  ".": "M0 74H18V92H0Z",
  ":": "M0 22H18V40H0ZM0 61H18V79H0Z",
  "+": "M0 39H19V20H35V39H54V55H35V74H19V55H0Z",
  "-": "M0 39H51V55H0Z",
  "/": "M32 0H49L17 92H0Z",
  N: "M0 0H19L40 49V0H58V92H39L18 44V92H0Z",
  R: "M0 0H45L57 12V46L45 58L59 92H38L27 59H19V92H0ZM19 18V42H38V18Z",
};
export type Glyph = keyof typeof glyphs;
const all = Object.keys(glyphs);
export const cell = { width: 144, height: 192 };
export function digitSheet(textures: SpriteTextures) {
  const texture = textures.paint("Racing figures", 6 * cell.width, 3 * cell.height, (ctx) => {
    ctx.fillStyle = "white";
    all.forEach((key, i) => {
      ctx.setTransform(
        2,
        0,
        0,
        2,
        (i % 6) * cell.width + 7 + (key === "1" ? 16 : 0),
        Math.floor(i / 6) * cell.height + 4,
      );
      ctx.fill(new Path2D(glyphs[key as Glyph]), "evenodd");
    });
  });
  const shapes = new Map(
    all.map((c, i) => [
      c,
      { x: (i % 6) * cell.width, y: Math.floor(i / 6) * cell.height, ...cell },
    ]),
  );
  return { texture, shapes };
}

export const paths = {
  badge:
    "M.2 5.1L7.3 7.4L12 12.6L16.7 7.4L23.8 5.1L18 10.8L12 19L6 10.8ZM8.3 6L11.8 7.3L11.8 11ZM15.7 6L12.2 7.3L12.2 11Z",
  boost: "M13 1H21L14 9H21L5 23L10 14H3Z",
  right: "M3 3H10L20 12L10 21H3L12 12Z",
  left: "M21 3H14L4 12L14 21H21L12 12Z",
  ahead: "M3 21V14L12 4L21 14V21L12 12Z",
  double: "M0 4H5L12 12L5 20H0L7 12ZM11 4H16L23 12L16 20H11L18 12Z",
  flag: "M3 2H5V23H3ZM6 3H10V7H6ZM14 3H18V7H14ZM10 7H14V11H10ZM18 7H22V11H18ZM6 11H10V15H6ZM14 11H18V15H14Z",
  retry: "M5 4A11 11 0 1 1 1.3 14H5.5A6.7 6.7 0 1 0 8 7L11 10H1V0Z",
  pause: "M5 3H10V21H5ZM14 3H19V21H14Z",
  play: "M6 2L22 12L6 22Z",
  brake: "M4 5H20L22 9V16L18 20H6L2 16V9ZM7 8H5V16H7ZM13 8H11V16H13ZM19 8H17V16H19Z",
  gas: "M7 1H17L20 5V20L17 23H7L4 20V5ZM7 5V8H17V5ZM7 10V13H17V10ZM7 15V18H17V15Z",
  handbrake: "M2 19L10 7L12 8L15 1L20 4L15 13L13 12L10 17H22V22H2Z",
  pointer: "M12 1L22 22L12 17L2 22Z",
  finish: "M1 12A11 11 0 1 1 23 12A11 11 0 1 1 1 12ZM5 12A7 7 0 1 0 19 12A7 7 0 1 0 5 12Z",
  speed: "M1 19L9 5H14L6 19ZM9 19L17 5H22L14 19Z",
};
export type Icon = keyof typeof paths;
export function icons(textures: SpriteTextures) {
  return iconAtlas(textures, paths, 4);
}

export function point(distance: number) {
  const p = road(Math.max(0, Math.min(courseLength, distance)));
  const t = p.z / 1711.86;
  return { u: 0.227 - p.x / 547 + 0.268 * t, v: 0.954 - 0.907 * t };
}
export function mapSheet(textures: SpriteTextures) {
  return textures.paint("Cape Vento route", 364, 664, (ctx) => {
    ctx.beginPath();
    for (let i = 0; i <= 184; i++) {
      const { u, v } = point(i * 10);
      ctx.lineTo(364 * u, 664 * v);
    }
    for (const [thickness, color] of [
      [31, "#071229"],
      [15, "#f6f6eb"],
    ] as const) {
      ctx.lineWidth = thickness;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  });
}
