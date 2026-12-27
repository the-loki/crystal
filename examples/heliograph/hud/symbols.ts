import type { SpriteTextures } from "@crystal/2d";
import { iconAtlas } from "@crystal/2d/vector";

const paths = {
  scope:
    "M2 3H9V5H4V10H2ZM22 3H15V5H20V10H22ZM2 21H9V19H4V14H2ZM22 21H15V19H20V14H22ZM7 8H9V16H7ZM11 6H13V18H11ZM15 9H17V15H15Z",
  wing: "M12 1 23 20 12 16 1 20ZM12 7 7 16 12 14 17 16Z",
  go: "M5 3 21 12 5 21Z",
  forward: "M3 10.75H16L11 5L13 3L22 12L13 21L11 19L16 13.25H3Z",
  pause: "M5 4H10V20H5ZM14 4H19V20H14Z",
  close: "M4 6 6 4 12 10 18 4 20 6 14 12 20 18 18 20 12 14 6 20 4 18 10 12Z",
  pin: "M12 1 23 12 12 23 1 12ZM12 4 4 12 12 20 20 12ZM12 9 15 12 12 15 9 12Z",
  craft:
    "M12 1 14 5 15 10 22 15 22 18 15 16 15 19 18 21 18 23 12 21 6 23 6 21 9 19 9 16 2 18 2 15 9 10 10 5Z",
  check: "M2 12 4 10 9 15 20 4 22 6 9 19Z",
  map: "M2 5 9 2 16 5 22 2V19L16 22 9 19 2 22ZM4 6V19L8 17V5ZM10 5V17L15 19V7ZM17 7V19L20 18V5Z",
  lock: "M1 1H9V3H3V9H1ZM15 1H23V9H21V3H15ZM1 15H3V21H9V23H1ZM21 15H23V23H15V21H21ZM10 10H14V14H10Z",
  ground: "M3 14 12 18 21 14V17L12 21 3 17ZM11 2H13V11L16 8 18 10 12 16 6 10 8 8 11 11Z",
  boost: "M3 10 12 2 21 10V14L12 6 3 14ZM3 18 12 10 21 18V22L12 14 3 22Z",
};
export type Icon = keyof typeof paths;

const glyphs = {
  H: [80, "M0 0H17V39H63V0H80V96H63V55H17V96H0Z"],
  E: [72, "M0 0H72V15H17V39H58V54H17V81H72V96H0Z"],
  L: [66, "M0 0H17V80H66V96H0Z"],
  I: [17, "M0 0H17V96H0Z"],
  O: [98, "M49 -1A49 49 0 1 1 48.999 -1Z M49 15A33 33 0 1 0 49.001 15Z"],
  G: [93, "M92 26L76 31A33 33 0 1 0 76 69V57H49V42H93V75Q77 97 49 97A49 49 0 1 1 92 26Z"],
  R: [
    81,
    "M0 0H47Q79 0 79 30Q79 53 58 59L81 96H61L39 61H17V96H0Z M17 15V46H45Q62 46 62 30Q62 15 45 15Z",
  ],
  A: [92, "M0 96L36 0H56L92 96H74L67 77H25L18 96Z M30 62H62L46 18Z"],
  P: [76, "M0 0H43Q76 0 76 32Q76 64 43 64H17V96H0Z M17 15V49H42Q59 49 59 32Q59 15 42 15Z"],
} as const;
export function art(textures: SpriteTextures) {
  const icons = iconAtlas(textures, paths, 3);
  const letters = Array.from("HELIOGRAPH", (c) => glyphs[c as keyof typeof glyphs]);
  const width = letters.reduce((a, [w]) => a + w + 12, -8);
  const wordmark = textures.paint("Heliograph lettering", width * 2, 204, (c) => {
    c.scale(2, 2);
    c.translate(2, 3);
    c.fillStyle = "#fff";
    for (const [advance, stroke] of letters) {
      c.fill(new Path2D(stroke), "evenodd");
      c.translate(advance + 12, 0);
    }
  });
  return { wordmark, icons };
}
