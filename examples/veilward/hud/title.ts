import type { SpriteTextures } from "@crystal/2d";
import { randomStream } from "@crystal/core";

type Canvas = OffscreenCanvasRenderingContext2D;

// Roman capitals cut from a common blade shape. The W and the outer V
// reach past the baseline like the sword below the dial.
const letters = [
  [107, "M-6 -7L43 0Q26 3 32 18L59 87L86 17Q92 3 74 0L112 -7Q100 0 94 14L54 120L10 10Q6 1 -6 -7Z"],
  [
    83,
    "M1 0H72L74 23Q65 6 52 6H29V45H51Q62 45 66 35V62Q62 51 51 51H29V94H52Q68 94 78 73L73 100H0Q14 97 14 86V14Q14 3 1 0Z",
  ],
  [49, "M0 0H46Q30 3 30 14V86Q30 97 46 100H0Q15 97 15 86V14Q15 3 0 0Z"],
  [77, "M0 0H46Q30 3 30 14V94H50Q66 94 77 72L71 100H0Q15 97 15 86V14Q15 3 0 0Z"],
  [
    127,
    "M-11 -4L29 0Q16 3 22 19L43 84L59 37L52 17Q47 3 38 0H76Q62 2 68 19L90 82L110 16Q114 4 99 0L133 -4Q123 1 117 17L87 113L62 46L40 113L5 13Q1 1 -11 -4Z",
  ],
  [
    101,
    "M-7 100Q5 96 11 81L47 -9L85 84Q91 96 103 100H60Q74 97 68 84L60 64H25L17 85Q12 97 28 100ZM28 57H57L42 20Z",
  ],
  [
    94,
    "M0 0H42Q81 0 81 26Q81 44 59 52C73 70 80 92 106 108C78 105 65 93 44 56L30 55V86Q30 97 46 100H0Q15 97 15 86V14Q15 3 0 0ZM30 6V49Q63 53 64 27Q65 3 30 6Z",
  ],
  [
    104,
    "M0 0H44C81 0 103 19 103 49C103 80 80 100 44 100H0Q15 97 15 86V14Q15 3 0 0ZM30 7V93Q82 102 86 51C86 20 68 1 30 7Z",
  ],
] as const;

// Stroke skeletons stay legible on devices without a CJK font.
const inscription = [
  "M2 2H22M12 2V22M3 22V7H21V22L18 21M6 11L9 13M6 16L9 18M15 11L18 13M15 16L18 18",
  "M2 3H22M8 1V5M16 1V5M6 6H18V11H6ZM7 8.5H17M2 13H22M10 11Q7 16 1 18M15 13Q18 16 23 17M12 14V23M6 21V17H18V21L16 20",
  "M1 2L5 5M1 10H5L3 15L5 18L1 22Q3 19 7 20Q15 23 23 21M8 3H21V7H8ZM14.5 1V9M6 9H23M9 17V11H20V17M14.5 13Q14 18 8 19M17 16L21 19",
  "M11 1L14 4M4 20Q6 16 6 5H22M1 22L4 20M8 8H12L9 13H12Q11 19 6 22M8 15Q11 23 23 21M15 9L21 7M18 8V18M14 13H22M14 18H22",
];

function motto(c: Canvas) {
  c.save();
  c.translate(428, 202);
  c.strokeStyle = "#f8d594";
  c.lineWidth = 1.36;
  inscription.forEach((d, i) => {
    c.save();
    c.translate(-116 + 56 * i, -16);
    c.transform(1.26, -0.07, -0.06, 1.27, 0, 0);
    c.stroke(new Path2D(d));
    c.restore();
  });
  c.fillStyle = "#ad3626";
  c.fill(new Path2D("M111 -15L135 -16L134 15L110 14Z"));
  c.strokeStyle = "#ffdb9c";
  c.lineWidth = 1.26;
  c.strokeRect(113, -13, 19, 25);
  c.stroke(new Path2D("M122 -10V9M119 -8L116 -2L119 6M126 -8L129 -2L126 6M116 -2H129"));
  c.fillStyle = "#dbb277";
  for (const side of [1, -1]) {
    c.save();
    c.scale(side, 1);
    c.fill(new Path2D("M164 0L178 -3L183 -1L338 0L183 1L178 3ZM276 0L287 -4L307 0L287 4Z"));
    c.restore();
  }
  c.restore();
}

function metal(c: Canvas) {
  const gradient = c.createLinearGradient(0, -10, 0, 117);
  gradient.addColorStop(0, "#ffdd99");
  gradient.addColorStop(0.24, "#fffbe2");
  gradient.addColorStop(0.53, "#ffedc2");
  gradient.addColorStop(0.65, "#d7b479");
  gradient.addColorStop(0.72, "#ffe5ab");
  gradient.addColorStop(1, "#c69247");
  c.save();
  c.translate(25, 32);
  const shapes = new Path2D();
  let x = 0;
  for (const [advance, d] of letters) {
    shapes.addPath(new Path2D(d), new DOMMatrix().translate(x, 0));
    x += advance + 9;
  }
  c.lineJoin = "miter";
  c.strokeStyle = "#4c2c17";
  c.lineWidth = 3.65;
  c.stroke(shapes);
  c.strokeStyle = "#f9c16b";
  c.lineWidth = 1.1;
  c.stroke(shapes);
  c.fillStyle = gradient;
  c.fill(shapes, "evenodd");
  c.clip(shapes, "evenodd");
  const dust = randomStream(807);
  for (let i = 0; i < 4250; i++) {
    c.fillStyle = i % 2 ? "#55321242" : "#fffeeeb0";
    c.fillRect(809 * dust(), 120 * dust(), 0.4 + 2 * dust(), 0.3 + dust());
  }
  c.restore();
}

export function wordmark(textures: SpriteTextures) {
  return textures.paint("Veilward gilt inscription", 1712, 480, (c) => {
    c.scale(2, 2);
    metal(c);
    motto(c);
  });
}
