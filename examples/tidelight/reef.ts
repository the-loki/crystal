import type { SpriteTextures } from "@crystal/2d";
import { randomStream } from "@crystal/engine";
import { type Dice, glow, line, oval, type Pen, path, tau, wash } from "./paint.ts";
import type { View } from "./view.ts";

function crag(c: Pen, r: Dice, x: number, y: number, w: number, h: number, shades: string[]) {
  c.save();
  c.translate(x, y);
  c.scale(w / 100, h / 100);
  const rim = wash(c, 0, 0, 24, 54, shades);
  path(c, "M-59 111 L-49 28 L-37 9 Q-33 1 -22 2 L19 -4 L31 -1 L47 18 L43 36 L52 56 L47 100Z", rim);
  path(c, "M-49 28 L-33 8 L-20 8 L-4 16 L-21 21 L-31 43 L-43 63Z", "#04597756");
  path(c, "M-34 9 L-23 2 L19 -4 L31 -1 L45 18 L25 11 L14 21 L0 15 L-10 16Z", "#61c9ce29");
  path(c, "M17 6 L27 11 L44 19 L42 37 L31 44 L24 26Z", "#10194256");
  path(c, "M-11 18 L4 20 L-5 41 L-16 44 L-22 78 L-26 52 L-19 33Z", "#040e2650");
  for (let i = 0; i < 48; i++) {
    const a = r() * 72 - 36,
      b = 4 + r() ** 2 * 35;
    const d = r() * 1.1 + 0.1;
    oval(c, a, b, d, d * 0.52, r() < 0.28 ? "#91ffe66b" : "#13204460");
  }
  c.restore();
}

function grass(
  c: Pen,
  r: Dice,
  x: number,
  y: number,
  height: number,
  n: number,
  palette: string[],
) {
  for (let i = 0; i < n; i++) {
    const spread = (i / (n - 1) - 0.5) * 1.7;
    c.save();
    c.translate(x, y);
    c.rotate(spread);
    const h = height * (0.42 + r() * 0.58) * (1 - Math.abs(spread) * 0.33);
    c.scale(h / 100, h / 100);
    const curl = 8 + r() * 21,
      side = r() > 0.5 ? 1 : -1;
    c.scale(side * (0.45 + r() * 1.13), 1);
    const limb = `M-4 0 C4 -42 ${-curl} -50 ${-curl * 0.5} -77 Q0 -102 6 -100
   C-6 -74 19 -59 11 -31 Q4 -17 4 0Z`;
    const g = wash(c, 0, -100, 10, 0, palette);
    path(c, limb, g);
    line(c, "M0 0 C10 -45 -12 -55 2 -90", "#c9ffed4b", 0.72);
    if (r() < 0.55) path(c, "M5 -99 Q-14 -66 6 -39 Q0 -62 5 -99", "#94ffe32a");
    c.restore();
  }
}

function antler(c: Pen, r: Dice, x: number, y: number, h: number, shades: string[]) {
  c.save();
  c.translate(x, y);
  c.scale(h / 120, h / 120);
  const color = wash(c, 0, -125, 18, 0, shades);
  function arm(x: number, y: number, angle: number, len: number, width: number, level: number) {
    const a = x + Math.sin(angle) * len,
      b = y - Math.cos(angle) * len;
    const cx = x + Math.sin(angle + 0.35) * len * 0.3,
      cy = y - len * 0.51;
    const branch = `M${x} ${y}Q${cx} ${cy} ${a} ${b}`;
    line(c, branch, color, width);
    line(
      c,
      `M${x - width * 0.26} ${y}Q${cx - width * 0.26} ${cy} ${a - width * 0.25} ${b}`,
      "#ffeebb62",
      width * 0.18,
    );
    if (!level) {
      oval(c, a, b, width * 0.58, width * 0.68, color);
      oval(c, a - 0.7, b - 0.8, width * 0.23, width * 0.26, "#ffecae87");
      return;
    }
    arm(a, b, angle * 0.42 - r() * 0.95, len * (0.57 + r() * 0.31), width * 0.76, level - 1);
    arm(a, b, angle * 0.47 + r() * 1.1, len * (0.57 + r() * 0.33), width * 0.73, level - 1);
  }
  arm(0, 0, 0, 36, 17, 4);
  arm(0, -10, -1.18, 43, 12, 3);
  arm(0, -18, 1.23, 51, 11, 3);
  c.restore();
}

function sponge(c: Pen, r: Dice, x: number, y: number, h: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = i / (n - 1) - 0.5;
    c.save();
    c.translate(x + a * h * 0.52, y);
    c.rotate(a * 0.78);
    const size = h * (0.43 + 0.61 * r());
    c.scale(size / 100, size / 100);
    const shade = wash(c, -18, -90, 22, 0, ["#f983af", "#ae529c", "#3b1b6a", "#201749"]);
    path(c, "M-14 6 C-24 -21 -8 -55 -20 -90 Q0 -109 20 -90 C6 -57 24 -33 18 9Z", shade);
    path(c, "M-13 -85 Q-3 -31 -14 -21 Q3 -44 -5 -89Z", "#ffe4ba4b");
    for (let j = 0; j < 20; j++) oval(c, r() * 28 - 13, -72 + r() * 60, 1.1, 1.7, "#47166470");
    oval(c, 0, -90, 20, 10, "#ffada2");
    oval(c, 1, -89, 15, 7, wash(c, 0, -95, 0, -83, ["#49155e", "#bd3e83"]));
    oval(c, -12, -96, 4.7, 1.8, "#ffe9b0", -0.4);
    c.restore();
  }
}

function polyps(c: Pen, r: Dice, x: number, y: number, h: number) {
  for (let i = 0; i < 23; i++) {
    const a = x + (r() - 0.5) * h * 1.3,
      b = y - r() * h;
    const radius = (0.02 + r() * 0.06) * h;
    line(c, `M${x} ${y}Q${a} ${y - h * 0.1} ${a} ${b}`, "#1e7486", 1.7);
    glow(c, a, b, radius * 4, "#6ffbdd57");
    oval(
      c,
      a,
      b,
      radius,
      radius * 1.17,
      wash(c, a, b - radius, a, b + radius, ["#ffeac3", "#54ffdb", "#1489a8"]),
    );
  }
}

function starfish(c: Pen, x: number, y: number, radius: number) {
  const s =
    "M0 -36 Q2 -39 8 -12 Q44 -10 35 -6 L13 4 Q24 37 18 31 L0 14 Q-29 41 -22 27 L-13 4 Q-51 -16 -27 -11 L-9 -11Z";
  c.save();
  c.translate(x, y);
  c.scale(radius / 35, radius / 42);
  c.rotate(-0.45);
  path(c, s, wash(c, 0, -30, 0, 28, ["#ffd893", "#fb726a", "#982358"]));
  for (let i = 0; i < 5; i++) {
    c.rotate(tau / 5);
    for (let j = 0; j < 4; j++) oval(c, 0, -6 - j * 6, 2.1 - j * 0.36, 2.5 - j * 0.46, "#ffdb9a");
  }
  c.restore();
}

const turquoise = ["#2dbdb1", "#086580", "#073259", "#081a43"];
const blue = ["#164573", "#0a2e5c", "#121540"];
const indigo = ["#138eae", "#0c416b", "#0a163f"];
const red = ["#ffcb8f", "#ff7867", "#dd4068", "#941d53"];
const pink = ["#ffa5bd", "#ee649f", "#922667"];
const green = ["#8ef5c0", "#1bb39e", "#004162"];

function grove(c: Pen, r: Dice, side: number) {
  c.save();
  c.scale(side, 1);
  for (let i = 0; i < 8; i++) {
    const x = i * 58;
    const y = 302 - x * 0.55;
    grass(c, r, x, -y, 90 + r() * 155, 8, blue);
    crag(c, r, x, -y, 162, 340, indigo);
  }
  grass(c, r, 12, -424, 290, 14, turquoise);
  grass(c, r, 129, -305, 152, 8, green);
  crag(c, r, 22, -435, 178, 490, turquoise);
  crag(c, r, 75, -338, 194, 416, indigo);
  grass(c, r, 245, -214, 135, 12, turquoise);
  antler(c, r, 85, -338, side === 1 ? 182 : 150, side === 1 ? red : pink);
  grass(c, r, 72, -292, 102, 18, indigo);
  polyps(c, r, 158, -283, 84);
  crag(c, r, 112, -267, 179, 302, indigo);
  crag(c, r, 25, -280, 172, 311, blue);
  grass(c, r, 330, -95, 181, 16, green);
  if (side === 1) {
    sponge(c, r, 218, -159, 115, 5);
    antler(c, r, 422, -81, 112, pink);
  } else {
    antler(c, r, 229, -166, 157, red);
    sponge(c, r, 405, -78, 132, 5);
  }
  grass(c, r, 38, -159, 320, 11, green);
  grass(c, r, 133, -183, 158, 9, turquoise);
  crag(c, r, 269, -142, 255, 200, turquoise);
  crag(c, r, 93, -190, 246, 228, indigo);
  polyps(c, r, 319, -100, 74);
  grass(c, r, 438, -14, 136, 10, turquoise);
  crag(c, r, 408, -78, 265, 196, indigo);
  starfish(c, 233, -133, 37);
  if (side === 1) antler(c, r, 40, -118, 167, pink);
  else sponge(c, r, 59, -95, 193, 7);
  grass(c, r, 5, -20, 212, 13, blue);
  grass(c, r, 146, -2, 175, 13, indigo);
  grass(c, r, 306, 8, 111, 16, blue);
  c.restore();
}

export function reef(textures: SpriteTextures, view: View) {
  const { width, height } = view;
  const factor = Math.min(2, 2100 / Math.max(width, height));
  return textures.paint(
    "The star gardens",
    Math.ceil(width * factor),
    Math.ceil(height * factor),
    (c) => {
      c.scale(factor, factor);
      const r = randomStream(1736);
      const s = Math.min(width / 1230, height / 855);
      c.save();
      c.translate(0, height);
      c.scale(s, s);
      const span = width / s;
      for (let i = 0; i < 26; i++) {
        const x = span * (0.1 + 0.8 * r()),
          y = 8 + 45 * r();
        grass(c, r, x, -y, 74 + r() * 60, 8, blue);
        if (i % 4 === 0) polyps(c, r, x, -y, 50);
        crag(c, r, x, -y, 205, 112, blue);
      }
      grove(c, r, 1);
      c.translate(span, 0);
      grove(c, r, -1);
      c.restore();
      c.fillStyle = wash(c, 0, height * 0.8, 0, height, ["#050e3200", "#050e3257", "#04112df2"]);
      c.fillRect(0, height * 0.8, width, height * 0.2);
    },
  );
}

export const tide = `
fn shade(texel:vec4f,uv:vec2f,tint:vec4f,data:vec4f)->vec4f {
 let sway=sin(uv.y*17.+uv.x*32.+data.x*1.25)*sin(data.x*0.41+uv.x*19.);
 let algae=textureSampleLevel(atlas,sampling,uv+vec2f(0.002,0.0009)*sway,0.);
 let shade=mix(vec3f(1),vec3f(1.16,0.72,1.3),data.y);
 return vec4f(algae.rgb*mix(shade,vec3f(0.69,0.85,1.33),data.z),algae.a);
}`;
