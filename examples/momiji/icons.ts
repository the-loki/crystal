import type { SpriteTextures } from "@crystal/2d";

type Paint = OffscreenCanvasRenderingContext2D;
function stroke(c: Paint, path: string) {
  c.stroke(new Path2D(path));
}
function tower(c: Paint) {
  for (let i = 0; i < 3; i++) {
    const x = 4 - i;
    const y = 11 + i * 7;
    stroke(
      c,
      `M${x} ${y - 1} Q${x + 3} ${y + 1} 16 ${y - 5} Q${29 - x} ${y + 1} ${32 - x} ${y - 1} L${22 + i} ${y + 1} H${10 - i} Z`,
    );
    c.strokeRect(11 - i, y + 1, 10 + i * 2, 4);
  }
  stroke(c, "M16 2V7M7 29H25");
}
function bridge(c: Paint) {
  stroke(
    c,
    "M2 17Q16 4 30 17M2 23Q16 10 30 23M2 26Q16 13 30 26M4 11V20M28 11V20M10 8V17M22 8V17M16 7V15M7 29H25",
  );
}
function gate(c: Paint) {
  stroke(c, "M2 6Q16 9 30 6L28 10Q16 11 4 10ZM5 16H27M10 10L8 28H5M22 10L24 28H27M16 10V16");
}
function moon(c: Paint) {
  stroke(c, "M25 20A10 10 0 0 1 12 7A10 10 0 1 0 25 20M21 5V12M17.5 8.5H24.5M26 12V16M24 14H28");
}
function sun(c: Paint) {
  c.beginPath();
  c.arc(16, 16, 6, 0, Math.PI * 2);
  c.stroke();
  c.translate(16, 16);
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    stroke(c, "M0 9V12");
  }
}
const drawings = {
  site0: tower,
  site1: bridge,
  site2: gate,
  light: moon,
  sun,
  home: (c: Paint) => stroke(c, "M14 8L6 16L14 24M7 16H27"),
  back: (c: Paint) => stroke(c, "M14 8L6 16L14 24M7 16H27"),
  photo: (c: Paint) => {
    stroke(c, "M6 10H10L12 7H20L22 10H26Q29 10 29 13V23Q29 25 27 25H5Q3 25 3 23V13Q3 10 6 10Z");
    c.beginPath();
    c.arc(16, 17, 5.1, 0, 2 * Math.PI);
    c.stroke();
  },
  hold: (c: Paint) =>
    stroke(
      c,
      "M10 6H22M10 26H22M16 2V6M16 26V30M10 8Q2 16 10 24H22Q30 16 22 8ZM14 8Q10 16 14 24M18 8Q22 16 18 24",
    ),
  reset: (c: Paint) => stroke(c, "M8 10A10 10 0 1 1 7 21M7 5V12H14"),
  check: (c: Paint) => stroke(c, "M5 17L13 24L28 7"),
};
export function icons(textures: SpriteTextures) {
  const entries = Object.entries(drawings);
  const atlas = textures.paint("Garden controls", 96 * entries.length, 96, (c) => {
    for (const [i, [, paint]] of entries.entries()) {
      c.save();
      c.translate(i * 96, 0);
      c.scale(3, 3);
      c.strokeStyle = "#fff";
      c.lineWidth = 1.74;
      paint(c);
      c.restore();
    }
  });
  const wash = textures.paint("Garden gradient", 4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "rgba(9,16,24,.8)");
    g.addColorStop(0.58, "rgba(10,15,24,.28)");
    g.addColorStop(1, "rgba(12,17,20,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
  });
  return {
    atlas,
    wash,
    rect(name: string) {
      return { x: 96 * entries.findIndex(([id]) => id === name), y: 0, width: 96, height: 96 };
    },
  };
}
