import type { SpriteTextures } from "@crystal/2d";
import { otter } from "./otter.ts";
import { glow, halo, line, oval, type Pen, path, sheet, star, tau, wash } from "./paint.ts";

function jelly(c: Pen, t: number) {
  const lift = 4 * Math.sin(t);
  const skirt = 1 + 0.085 * Math.cos(t);
  for (let i = 0; i < 5; i++) {
    const x = 70 + 13 * (i - 2) * skirt;
    const tail = 149 - Math.abs(i - 2) * 15;
    const curl = 11 * Math.sin(t + i * 0.82);
    const d = `M${x} ${63 + lift} C${x - curl * 2} 93 ${x + curl * 1.8} 103 ${x + curl} ${tail}`;
    line(c, d, wash(c, x, 72, x, tail, ["#9d1eac", "#bd31cc", "#f885f9"]), 9 - Math.abs(i - 2));
    line(c, d, wash(c, x, 72, x, tail, ["#c922e7", "#ff74f5", "#ffaabb"]), 4);
    glow(c, x + curl, tail, 10, "#ff3ed3ab");
    oval(c, x + curl, tail, 3, 3, "#ffd6ff");
  }
  c.save();
  c.translate(70, 60 + lift);
  c.scale(skirt, 1 / Math.sqrt(skirt));
  glow(c, 0, 0, 60, "#e553ffd4");
  const tones = halo(c, -13, -54, 104, ["#ffdac9", "#ff63b1", "#e73999", "#8f199e", "#39167d"]);
  const shape =
    "M-49 3 C-52 -23 -34 -47 -4 -48 C30 -50 52 -26 49 7 C49 21 36 30 29 19 C21 30 8 29 2 22 C-2 32 -19 33 -25 22 C-40 32 -53 17 -49 3Z";
  path(c, shape, tones, "#581263", 3);
  line(c, "M-48 -3 C-45 -24 -30 -45 -4 -47 C24 -49 40 -28 44 -17", "#ffa7ce", 3.5);
  path(
    c,
    "M-46 0 Q-19 -15 -4 -9 Q11 -4 46 -7 C53 22 35 22 30 12 Q18 26 4 16 Q-9 28 -23 17 Q-46 30 -46 0",
    "#7e1b908a",
  );
  for (const [x, y] of [
    [-27, -6],
    [7, -4],
  ]) {
    oval(c, x, y, 7.2, 10.4, "#380f4c");
    oval(c, x - 1, y + 1, 4.6, 7.7, "#ffe786");
    oval(c, x - 2, y - 2, 2.6, 4.7, "#fffee5");
  }
  line(c, "M-35 -18 L-20 -10 M0 -10 L17 -17", "#531054", 4.3);
  line(c, "M-15 9 Q-10 2 -6 9", "#591258", 2.7);
  oval(c, -39, 6, 5.4, 3.3, "#ff65a1");
  oval(c, 19, 6, 6.1, 3.5, "#ff65a1");
  oval(c, -18, -32, 11, 4.7, "#fff2de", -0.45);
  oval(c, -32, -23, 3.1, 3.4, "#fff2de");
  for (const [x, y, r] of [
    [15, -29, 4.4],
    [26, -23, 2.1],
    [4, -32, 2],
    [32, -8, 3.2],
    [32, 0, 1.7],
    [25, -3, 1.6],
  ]) {
    oval(c, x, y, r, r, "#ffadb7");
  }
  line(c, "M-46 12 Q-39 29 -25 19 Q-15 33 1 20 Q12 30 29 17 Q39 26 46 11", "#ff9eea", 3.1);
  c.restore();
}

export function seashell(c: Pen) {
  c.translate(42, 41);
  const fan =
    "M-15 22 Q-39 10 -35 -4 Q-35 -15 -26 -16 Q-25 -29 -13 -27 Q-7 -37 4 -32 Q11 -34 15 -27 Q28 -28 29 -16 C44 -12 38 13 14 22 L12 29 L-12 29Z";
  const shade = wash(c, -4, -30, 9, 27, ["#fffdb1", "#ffdb47", "#ff9217", "#d44514"]);
  path(c, fan, shade, "#ab4314", 3.9);
  path(c, fan, "#ffffaa00", "#fff8a9", 2.7);
  for (const [x, y] of [
    [-27, -15],
    [-13, -27],
    [14, -26],
    [28, -14],
  ]) {
    line(c, `M${x} ${y}L${x * 0.16} 24`, "#de6a22", 2.2);
    line(c, `M${x + 2.4} ${y}L${x * 0.16 + 1} 24`, "#ffe258", 2.5);
  }
  path(c, "M-32 5 Q-18 30 0 19 Q24 27 33 2 Q31 18 12 25 L-14 26Z", "#cb441d");
  oval(c, 0, 10, 25, 11, "#e8761a");
  oval(c, 0, 7, 19, 11, "#b83316");
  glow(c, 0, -2, 29, "#fff3a1");
  path(
    c,
    "M0 -22 L6 -9 L21 -7 L10 4 L13 18 L0 11 L-14 18 L-11 3 L-21 -7 L-6 -9Z",
    wash(c, -1, -17, 3, 14, ["#ffffff", "#fffecf", "#fff297"]),
    "#ffb721",
    2,
  );
  oval(c, 0, 26, 12, 5, "#ffe064", 0, "#ffb02a", 2);
  line(c, "M-5 25 L5 25", "#ffeeb9", 1.7);
}

function bubble(c: Pen) {
  oval(
    c,
    21,
    21,
    18.7,
    18.7,
    halo(c, 19, 19, 24, ["#188dc100", "#81ffed17", "#87fff4b9"]),
    0,
    "#9cfff7a1",
    1.4,
  );
  line(c, "M7 14 Q10 7 16 7", "#eefff8", 2.2);
  line(c, "M21 36 Q31 36 35 26", "#5eeff4", 2.1);
  oval(c, 22, 6, 2.2, 2.2, "#fff");
}

function fish(c: Pen, shade: string[]) {
  const body = wash(c, 23, 5, 32, 37, shade);
  path(c, "M27 20 Q8 4 3 7 L7 20 L3 34 Q11 35 27 20Z", body);
  path(c, "M24 13 Q29 6 42 3 Q55 2 49 16 Q38 20 34 33 Q23 32 24 13", body);
  path(c, "M15 20 Q39 -4 61 19 Q46 42 15 20", body);
  oval(c, 50, 18, 2.5, 2.6, "#0b4471");
  path(c, "M28 19 Q24 12 41 10 Q34 16 38 28 L32 28Z", "#ffffff8a");
}

function ray(c: Pen, t: number) {
  const fin = Math.sin(t) * 21;
  path(
    c,
    `M27 53 C58 53 54 ${20 + fin} 111 ${4 + fin} Q88 29 119 43
 C137 55 145 36 153 46 Q148 60 139 60 Q137 76 119 73
 Q83 69 79 ${97 - fin} Q72 ${78 - fin} 32 61 L0 59Z`,
    "#094570",
  );
  line(c, "M40 55 Q23 53 4 55", "#094570", 3);
  oval(c, 120, 55, 2, 2, "#9aedf9");
}

export function artwork(textures: SpriteTextures) {
  return sheet(textures, "Tidelight atlas", 2048, (tile) => {
    const animate = (n: number, w: number, h: number, paint: (c: Pen, phase: number) => void) =>
      Array.from({ length: n }, (_, i) => tile(w, h, (c) => paint(c, (tau * i) / n)));
    const swimmer = animate(16, 202, 169, otter);
    const blink = tile(202, 169, (c) => otter(c, 0, true));
    const medusa = animate(12, 140, 165, jelly);
    const manta = animate(6, 160, 126, (c, t) => {
      c.translate(1, 16);
      ray(c, t);
    });
    const shell = tile(84, 82, seashell);
    const orb = tile(42, 42, bubble);
    const flare = tile(42, 48, (c) => star(c, 21, 24, 20, 23, "#fffde0"));
    const light = tile(156, 156, (c) => glow(c, 78, 78, 78, "#ffffff"), 1);
    const shoal = [
      tile(64, 38, (c) => fish(c, ["#36d7dc", "#067fb2", "#013269"])),
      tile(64, 38, (c) => fish(c, ["#ffee96", "#ff9b4c", "#fc536f"])),
      tile(64, 38, (c) => fish(c, ["#c1fff3", "#25e8d2", "#0e72ad"])),
    ];
    return {
      swimmer,
      blink,
      medusa,
      manta,
      shell,
      orb,
      flare,
      light,
      shoal,
    };
  });
}
export type Art = ReturnType<typeof artwork>;
