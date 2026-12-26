import type { SpriteTextures } from "@crystal/2d";
import { halo, line, oval, type Pen, path, sheet, star, wash } from "./paint.ts";

function branding(c: Pen) {
  c.save();
  c.translate(4, 0);
  c.transform(1, 0, -0.116, 1, 6, 0);
  c.font = '900 48px "Noto Serif CJK SC", "Songti SC", serif';
  c.letterSpacing = "4px";
  c.strokeStyle = "#073355";
  c.lineWidth = 3;
  c.strokeText("潮光", 3, 50);
  c.fillStyle = wash(c, 0, 14, 0, 55, ["#fffeec", "#f3fffe", "#8df8f3"]);
  c.fillText("潮光", 3, 48);
  c.restore();
  path(c, "M0 57 Q24 50 62 54 Q108 59 121 45 Q112 59 72 60 Q33 54 0 57", "#59f8d6");
  star(c, 110, 14, 9, 13, "#ffe99b");
  star(c, 121, 23, 3.2, 5.4, "#fff");
  oval(c, 7, 6, 2.4, 2.3, "#aefffb");
  c.font = "900 12px system-ui";
  c.letterSpacing = "4.2px";
  c.fillStyle = "#e7fff9";
  c.fillText("TIDELIGHT", 10, 74);
}

function heart(c: Pen) {
  const candy = wash(c, 20, 7, 20, 36, ["#ffb6aa", "#ff5b69", "#ed2846", "#ad1248"]);
  const shape = "M21 37 C12 32 0 20 3 11 Q7 0 21 9 C30 -1 41 6 39 17 Q37 28 21 37Z";
  path(c, shape, candy, "#561e48", 4.1);
  line(c, shape, "#ffdbc6", 1.9);
  path(c, "M6 16 Q5 7 14 8 Q17 9 14 11 Q10 13 9 17Z", "#fff8d0");
  oval(c, 10, 20, 1.7, 1.7, "#ffcab1");
  line(c, "M21 33 Q29 27 32 22", "#ff8d89", 1.6);
}

function control(c: Pen, kind: string) {
  oval(
    c,
    32,
    32,
    30,
    30,
    halo(c, 25, 7, 60, ["#3ebac7c0", "#0d4d71c9", "#082b51d2"]),
    0,
    "#a8fff2ba",
    1.8,
  );
  line(c, "M10 18 Q24 -1 44 8", "#dafff980", 1.9);
  line(c, "M16 54 Q38 67 54 45", "#46eae780", 1.7);
  const white = "#f2ffef";
  if (kind === "home") line(c, "M45 32H19 M30 20L18 32L30 44", white, 4.6);
  if (kind === "restart") {
    line(c, "M20 23A15 15 0 1 1 18 38", white, 4);
    line(c, "M19 15L19 27H31", white, 4);
  }
  if (kind === "pause") line(c, "M25.5 20V44M38.5 20V44", white, 6.6);
}

function bolt(c: Pen) {
  oval(c, 57, 57, 54.5, 54.5, "#0b3256", 0, "#88fdec", 2.1);
  oval(
    c,
    57,
    57,
    46.5,
    46.5,
    halo(c, 57, 12, 92, ["#b7ffdc", "#18e9d3", "#069eb9", "#094e91"]),
    0,
    "#b1fff3",
    2,
  );
  line(c, "M22 44 Q32 17 56 17", "#e2ffe9", 3.1);
  line(c, "M32 87 Q63 111 92 74", "#68fff8", 2.6);
  path(c, "M27 49 L46 49 L42 54L24 54Z M35 59H41L33 65H29Z", "#fff2b2");
  path(c, "M39 31 L55 51 L38 69L53 68L70 50L54 31Z", "#fffdb2", "#086496", 1.5);
  path(c, "M57 31 L76 51 L58 69L73 68L90 50L74 31Z", "#fffef1", "#086496", 1.5);
}

function route(c: Pen) {
  for (let side = 0; side < 2; side++) {
    c.save();
    if (side) {
      c.translate(196, 0);
      c.scale(-1, 1);
    }
    line(c, "M8 16 H78", wash(c, 9, 16, 84, 16, ["#81dfdd00", "#b5fff2"]), 1.4);
    path(c, "M59 16L68 13L74 16L69 19Z", "#c2ffef");
    c.restore();
  }
  line(c, "M69 16H127", "#91ffda", 1.6);
}

export function icons(textures: SpriteTextures) {
  return sheet(textures, "Tidelight controls", 1024, (tile) => {
    const title = tile(128, 82, branding, 3);
    const life = tile(42, 40, heart, 3);
    const home = tile(64, 64, (c) => control(c, "home"), 2);
    const pause = tile(64, 64, (c) => control(c, "pause"), 2);
    const restart = tile(64, 64, (c) => control(c, "restart"), 2);
    const dash = tile(114, 114, bolt, 2);
    const path = tile(196, 32, route, 2);
    const mark = tile(
      16,
      18,
      (c) => {
        line(c, "M8 2L14 9L8 16L2 9Z", "#ffe887", 2.5);
        oval(c, 8, 9, 3.2, 3.2, "#fff0bf");
      },
      3,
    );
    const dot = tile(8, 8, (c) => oval(c, 4, 4, 3.2, 3.2, "#cefffa"), 2);
    return { title, life, home, pause, restart, dash, path, mark, dot };
  });
}
