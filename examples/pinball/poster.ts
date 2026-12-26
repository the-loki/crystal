import type { SpriteTextures } from "@crystal/2d";
import {
  at,
  blossom,
  cloud,
  deep,
  dot,
  glow,
  gold,
  type Ink,
  illustration,
  ivory,
  path,
  red,
  sans,
  scallops,
  star,
  tau,
  text,
  wine,
} from "./art.ts";

function seal(c: Ink) {
  c.beginPath();
  c.fillStyle = red;
  c.roundRect(0, 0, 30, 112, 3);
  c.fill();
  c.strokeStyle = ivory;
  c.lineWidth = 1;
  c.strokeRect(3, 3, 24, 106);
  [..."よいまつり"].forEach((ch, i) => {
    text(c, ch, 15, i * 20 + 15, 16, ivory);
  });
}

function sun(c: Ink) {
  glow(c, 0, 0, 175, "#e5351f44");
  dot(c, 0, 0, 144, "", "#eebb63aa", 1.2);
  dot(c, 0, 0, 139, "", "#eebb6366", 0.8);
  const brush = c.createLinearGradient(0, -124, 0, 122);
  brush.addColorStop(0, "#ff6331");
  brush.addColorStop(1, wine);
  c.beginPath();
  c.arc(0, 0, 127, 0, tau);
  c.fillStyle = brush;
  c.fill();
  c.save();
  c.clip();
  c.globalAlpha = 0.21;
  c.translate(-157, -9);
  scallops(c, 300, 175, 27, wine, gold);
  c.restore();
  for (let i = 0; i < 31; i++) {
    c.rotate(tau / 31);
    dot(c, 0, 134, 1.27, gold);
  }
}

function logo(c: Ink) {
  at(c, 185, 209, 1, 0, sun);
  at(c, 97, 129, 0.87, 0, cloud);
  at(c, 262, 292, 0.88, Math.PI, cloud);
  at(c, 69, 251, 0.96, -0.07, seal);
  at(c, 291, 135, 1.1, 0.09, (c) => blossom(c, ivory));
  at(c, 72, 80, 0.58, -0.32, (c) => blossom(c, red));
  for (const [x, y, s] of [
    [49, 165, 0.65],
    [88, 57, 0.83],
    [291, 86, 0.7],
    [303, 327, 0.74],
    [121, 355, 0.7],
    [314, 160, 0.52],
  ]) {
    at(c, x, y, s, 0, star);
  }
  c.save();
  c.translate(185, 204);
  c.rotate(-0.109);
  c.transform(1, 0, -0.09, 1, 0, 0);
  c.scale(1.1, 0.99);
  for (const [offset, color] of [
    [9, deep],
    [4, wine],
    [0, ivory],
  ] as const) {
    text(c, "宵", -5, -79 + offset, 160, color);
    text(c, "祭", 2, 76 + offset, 175, color);
  }
  c.restore();
}

export function poster(textures: SpriteTextures) {
  return illustration(
    textures,
    "Pinball poster",
    366,
    540,
    (c) => {
      logo(c);
      text(c, "YOI MATSURI", 183, 411, 30, ivory, 'Georgia, "DejaVu Serif",serif', 3);
      text(c, "PINBALL", 183, 455, 15, gold, "Arial, sans-serif", 6.5);
      for (const sign of [-1, 1]) {
        c.save();
        c.translate(183, 454);
        c.scale(sign, 1);
        path(c, "M70 0 L139 -1 L147 0 L139 1Z", gold);
        at(c, 68, 0, 0.43, 0, star);
        c.restore();
      }
      text(c, "点亮三面祭鼓  +900", 183, 515, 17, "#eedab4", sans, 2.3);
    },
    2.5,
  );
}

const digits = [
  "abcdef",
  "bc",
  "abdeg",
  "abcdg",
  "bcfg",
  "acdfg",
  "acdefg",
  "abc",
  "abcdefg",
  "abcdfg",
];
export function counter(textures: SpriteTextures) {
  return illustration(
    textures,
    "Pinball counter",
    480,
    80,
    (c) => {
      for (const [i, on] of digits.entries()) {
        const segments = [
          [24, 10, 0],
          [39, 25, 1],
          [39, 55, 1],
          [24, 70, 0],
          [9, 55, 1],
          [9, 25, 1],
          [24, 40, 0],
        ];
        for (const [n, [x, y, d]] of segments.entries()) {
          const lit = on.includes("abcdefg"[n]);
          at(c, x + i * 48, y, 1, (d * Math.PI) / 2, (c) => {
            c.shadowColor = "#ff681dcc";
            c.shadowBlur = lit ? 15 : 0;
            path(c, "M-14 0 L-10 -4 H10 L14 0 L10 4 H-10Z", lit ? "#ffc663" : "#67392666");
            if (lit) path(c, "M-9 0 H9", "", ivory, 1.65);
          });
        }
      }
    },
    2,
  );
}

export function chromeBall(textures: SpriteTextures) {
  return illustration(
    textures,
    "Pinball ball",
    48,
    48,
    (c) => {
      const sheen = c.createRadialGradient(15, 10, 1, 24, 24, 22);
      for (const [n, color] of [
        "#ffffff",
        "#bbdaef",
        "#526382",
        "#283654",
        "#a8c7dd",
        "#505d77",
      ].entries())
        sheen.addColorStop(n / 5, color);
      c.beginPath();
      c.arc(24, 24, 21, 0, tau);
      c.fillStyle = sheen;
      c.fill();
      dot(c, 24, 24, 21, "", "#cadbea", 1);
      dot(c, 15, 14, 5, ivory);
    },
    2,
  );
}

export function haze(textures: SpriteTextures) {
  return illustration(textures, "Pinball glow", 136, 136, (c) => {
    glow(c, 68, 68, 68, "#ff461850");
    glow(c, 68, 68, 40, "#ffa02d55");
    glow(c, 68, 68, 22, "#ffedb976");
  });
}

export function fringe(textures: SpriteTextures) {
  return illustration(textures, "Pinball fringe", 860, 520, (c) => {
    c.translate(-56, -64);
    scallops(c, 944, 644, 57, "#0a1c2b", "#20828a");
    const fade = c.createLinearGradient(0, 0, 620, 640);
    fade.addColorStop(0, "#00000077");
    fade.addColorStop(0.74, "#00000000");
    c.fillStyle = fade;
    c.globalCompositeOperation = "destination-in";
    c.fillRect(0, 0, 916, 644);
  });
}
