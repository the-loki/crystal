import type { SpriteTextures } from "@crystal/2d";
import { iconAtlas } from "@crystal/2d/vector";
import { randomStream } from "@crystal/core";

const paths = {
  blade:
    "M12 0L14 7L12 20L10 7ZM3 9L4 12L10 16L12 24L14 16L20 12L21 9L16 12L12 20L8 12ZM5 3L8 5L9 12L6 9ZM19 3L16 5L15 12L18 9Z",
  jewel: "M12 1L16 12L12 23L8 12Z",
  star: "M12 0L14 10L24 12L14 14L12 24L10 14L0 12L10 10Z",
  lock: "M9 2H3V8L5 5ZM15 2H21V8L19 5ZM9 22H3V16L5 19ZM15 22H21V16L19 19ZM12 5L17 12L12 19L7 12ZM12 8L9 12L12 16L15 12Z",
  attack:
    "M1 8L5 7L17 18L19 17L20 18L18 20L21 22L19 23L17 21L15 23L14 22L16 20L3 11ZM3 22L7 18L6 16L9 17L12 14L10 12L6 15L5 13L4 14L5 17L1 21ZM12 10L19 3L23 2L22 6L15 13Z",
  parry: "M3 5L12 1L21 5L20 14L12 23L4 14ZM6 7L7 13L12 19L17 13L18 7L12 4ZM12 6L15 11L12 16L9 11Z",
  dodge: "M1 9L9 6L6 3L18 5L23 11L19 18L8 22L12 18L3 17L13 14L17 11L14 8ZM0 14L10 10L14 11L10 13Z",
  jump: "M1 17L12 2L23 17L12 9ZM5 22L12 12L19 22L12 18Z",
  burst: "M12 0L15 8L23 4L18 12L23 20L15 16L12 24L9 16L1 20L6 12L1 4L9 8ZM12 7L9 12L12 17L15 12Z",
  heal: "M8 1H16L15 5H9ZM8 6H16V9Q25 15 17 22L12 23L7 22Q-1 15 8 9ZM10 8V11Q5 14 7 17L12 21L17 17Q19 14 14 11V8ZM12 10L14 15L12 19L10 15Z",
  pause: "M6 4H10V20H6ZM14 4H18V20H14Z",
  target:
    "M12 1L14 5L12 9L10 5ZM12 15L14 19L12 23L10 19ZM1 12L5 10L9 12L5 14ZM15 12L19 10L23 12L19 14Z",
  wing: "M1 12L7 5L22 0L12 9L22 6L12 13L20 11L12 17L8 17L4 24L5 16Z",
};
export type Icon = keyof typeof paths;
export function symbols(textures: SpriteTextures) {
  return iconAtlas(textures, paths, 5);
}

const turn = Math.PI * 2;
export function clockFace(textures: SpriteTextures) {
  return textures.paint("Veilward hour wheel", 640, 640, (c) => {
    c.translate(320, 320);
    c.scale(3, 3);
    c.lineCap = "butt";
    c.fillStyle = c.strokeStyle = "white";
    for (const r of [53, 57, 66, 86, 90]) {
      c.lineWidth = r === 86 ? 1.65 : r === 53 ? 2 : 0.72;
      c.beginPath();
      c.arc(0, 0, r, 0, turn);
      c.stroke();
    }
    for (let i = 0; i < 72; i++) {
      c.rotate(turn / 72);
      c.fillRect(-0.55, 58, 1.1, i % 3 === 0 ? 7 : 4);
      if (i % 6 === 5) {
        c.fill(new Path2D("M0 82L3 76L0 68L-3 76ZM0 105L3 90L0 82L-3 90ZM0 62L3 53L0 40L-3 53Z"));
      } else if (i % 2 === 0) {
        c.lineWidth = 1.45;
        c.stroke(
          new Path2D(i % 4 === 0 ? "M-6 73L0 81L6 73M0 79V70" : "M-5 71L-3 80L3 71L5 80M-6 76H6"),
        );
      }
    }
  });
}

export function brush(textures: SpriteTextures) {
  return textures.paint("Dry ink stroke", 960, 200, (c) => {
    const rand = randomStream(9108);
    c.strokeStyle = "white";
    for (let i = 0; i < 590; i++) {
      const y = rand() * 2 - 1;
      const k = Math.abs(y);
      c.lineWidth = 1 + 5 * rand();
      c.globalAlpha = (1 - k ** 2) * (0.29 + 0.71 * rand());
      const left = 10 + (rand() + 1.26 * k * k) * 135,
        right = 950 - (rand() + 1.66 * k * k) * 121;
      c.beginPath();
      c.moveTo(left, 100 + 69 * y + rand() * 26);
      c.quadraticCurveTo(454, 110 + y * 102, right, 74 + 65 * y + rand() * 27);
      c.stroke();
    }
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 1300; i++) {
      c.globalAlpha = rand() * 0.28;
      c.fillRect(rand() * 960, rand() * 200, 1 + rand() ** 5 * 29, 0.24 + rand() * 0.96);
    }
  });
}
