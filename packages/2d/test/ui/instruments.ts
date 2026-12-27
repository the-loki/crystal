import { type Color, type Sprite, SpriteBatch, SpriteTextures } from "@crystal/2d";
import { digits, TextAtlas, type TextStyle } from "@crystal/2d/ui";
import { iconAtlas, VectorPaint } from "@crystal/2d/vector";
import type { Memory } from "@crystal/resources";
import { chassis, course, plate } from "./engraving.ts";

const ice: Color = [0.91, 0.97, 1, 1],
  ash: Color = [0.51, 0.64, 0.7, 1],
  dim: Color = [0.17, 0.26, 0.32, 1];
const mint: Color = [0.36, 1, 0.89, 1],
  wave: Color = [0.01, 0.57, 0.64, 1];
const orange: Color = [1, 0.36, 0.17, 1],
  amber: Color = [1, 0.71, 0.35, 1];
const dial = { x: 1280, y: 738, start: 0.78 * Math.PI, sweep: 1.44 * Math.PI };
const font = '"DejaVu Sans", "Arial", sans-serif';

function lettering(atlas: TextAtlas) {
  const captions: Sprite[] = [];
  function show(sprite: Sprite) {
    sprite.y = Math.round(sprite.y - sprite.height / 2);
    captions.push(sprite);
  }
  function text(
    str: string,
    x: number,
    y: number,
    size = 21,
    color: Color = ash,
    align: TextStyle["align"] = "left",
    spacing = 3,
    italic = false,
  ) {
    show(
      atlas.label(str, x, y, {
        font,
        size,
        color,
        align,
        letterSpacing: spacing,
        weight: 700,
        italic,
      }),
    );
  }
  function number(
    value: string,
    x: number,
    y: number,
    size: number,
    color: Color = ice,
    align: TextStyle["align"] = "center",
    cell = size * 0.67,
  ) {
    for (const sprite of digits(atlas, value, x, y, {
      font,
      size,
      cell,
      color,
      align,
      italic: true,
      weight: 700,
    }))
      show(sprite);
  }
  return { captions, text, number };
}
type Type = ReturnType<typeof lettering>;

function bar(
  x: number,
  y: number,
  width: number,
  height: number,
  color: Color = dim,
  rotation = 0,
): Sprite {
  return { x, y, width, height, color, rotation, radius: rotation ? 0.5 : 0 };
}

function frame({ text, number }: Type, lines: Sprite[]) {
  text("ALTA", 177, 79, 44, ice, "left", 9, true);
  text("RS 07", 395, 82, 26, ash, "left", 5, true);
  text("LAP", 2135, 81, 25, ash);
  number("02", 2267, 75, 47);
  text("/", 2327, 79, 36, dim, "center", 0, true);
  number("03", 2395, 79, 32, ash);
  for (let i = 0; i < 20; i++) {
    if (((i % 5) + Math.floor(i / 5)) % 2)
      lines.push(bar(2012 + 11 * (i % 5), 59 + 11 * Math.floor(i / 5), 11, 11, ice));
  }
  lines.push(bar(370, 56, 2, 50), bar(2090, 58, 2, 42));
  text("TRACK", 169, 1374, 26, ice, "left", 4, true);
  text("ABS", 479, 1375);
  text("ON", 558, 1375, 23, mint);
  text("TCS", 901, 1375);
  number("2", 1000, 1375, 32, mint);
  text("FUEL", 1486, 1375);
  number("17.2", 1646, 1375, 32);
  text("L", 1702, 1375);
  text("OIL", 1895, 1375);
  number("104", 2021, 1375, 32);
  text("°C", 2068, 1375);
  text("DRY", 2359, 1374, 23, ice);
}

function telemetry({ text, number }: Type, lines: Sprite[], paint: VectorPaint, shades: Sprite[]) {
  text("KASUMI PASS", 108, 230, 39, ice, "left", 3, true);
  text("NIGHT CIRCUIT    /    5.42 KM", 111, 290);
  text("CURRENT LAP", 111, 899);
  number("01:28.462", 106, 983, 78, ice, "left");
  lines.push(bar(112, 1059, 516, 2));
  text("BEST", 111, 1116);
  number("01:29.104", 616, 1116, 38, ice, "right");
  text("DELTA", 111, 1204);
  number("-0.642", 616, 1204, 43, mint, "right");

  text("DRIVETRAIN", 2449, 230, 39, ice, "right", 3, true);
  text("AWD    /    TYRE TEMP °C", 2449, 290, 21, ash, "right");
  for (const [x, l, r] of [
    [1955, "84", "91"],
    [2386, "82", "89"],
  ] as const) {
    number(l, x, 437, 38, mint);
    number(r, x, 718, 38, amber);
    for (const y of [437, 718]) lines.push(bar(x < 2166 ? 1994 : 2312, y, 30, 2));
  }
  const meters = [
    ["E-BOOST", 78, mint],
    ["THROTTLE", 92, ice],
    ["BRAKE", 0, orange],
  ] as const;
  meters.forEach(([label, value, color], i) => {
    const x = 1933,
      y = 894 + i * 134;
    text(label, x, y);
    number(String(value), 2396, y, 38, color, "right");
    text("%", 2407, y + 2, 24, color);
    const groove = bar(x, y + 46, 512, 13);
    shades.push(paint.gradient(groove, dim, dim));
    if (value) shades.push(paint.gradient({ ...groove, width: (512 * value) / 100 }, wave, color));
    for (let j = 1; j < 20; j++)
      lines.push(bar(x + (512 * j) / 20, y + 46, 3, 13, [0.03, 0.07, 0.1, 1]));
  });
}

function radial(r: number, width: number, height: number, t: number, color: Color) {
  const angle = dial.start + dial.sweep * t;
  return bar(
    dial.x + r * Math.cos(angle) - width / 2,
    dial.y + r * Math.sin(angle) - height / 2,
    width,
    height,
    color,
    angle,
  );
}

function scale({ text, number }: Type, lines: Sprite[], paint: VectorPaint, shades: Sprite[]) {
  shades.push(
    paint.arc({ ...dial, radius: 516, thickness: 22, from: [0.16, 0.23, 0.26, 1] }),
    paint.arc({
      ...dial,
      radius: 516,
      thickness: 22,
      from: [0.55, 0.15, 0.07, 1],
      start: dial.start + 0.8 * dial.sweep,
      sweep: dial.sweep * 0.2,
    }),
    paint.arc({ ...dial, radius: 487, thickness: 9, from: dim, segments: 100, gap: 0.19 }),
  );
  for (let i = 0; i <= 100; i++) {
    const length = i % 10 === 0 ? 32 : i % 5 === 0 ? 21 : 10;
    const t = i / 100;
    const color = i >= 80 ? orange : i % 10 === 0 ? ice : ash;
    lines.push(radial(524 + length / 2, length, i % 10 === 0 ? 5 : 2, t, color));
    if (i % 10 === 0) {
      const angle = dial.start + t * dial.sweep;
      number(
        String(i / 10),
        dial.x + 423 * Math.cos(angle),
        dial.y + 423 * Math.sin(angle),
        48,
        color,
      );
    }
  }
  text("RPM   × 1000", 1280, 443, 22, ash, "center", 5);
  text("KM / H", 1280, 787, 32, ice, "center", 9);
  text("M A N U A L", 1280, 1082, 19, ash, "center", 3);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++)
      lines.push(
        bar(1276 + side * (119 + i * 25), 924, 12, 39, [0.26, 0.52, 0.55, 1 - i * 0.13], 0.24),
      );
  }
  lines.push({
    ...bar(1211, 880, 138, 126, [0.06, 0.14, 0.17, 1]),
    radius: 23,
    stroke: mint,
    strokeWidth: 3,
  });
}

function motion(
  { number, text }: Type,
  lines: Sprite[],
  paint: VectorPaint,
  shades: Sprite[],
  speed: number,
) {
  const p = Math.min(speed / 338, 1);
  const color = p >= 0.8 ? orange : mint;
  shades.push(
    paint.arc({ ...dial, radius: 524, thickness: 38, progress: p, from: [0, 0.94, 0.92, 0.12] }),
    paint.arc({ ...dial, radius: 516, thickness: 22, progress: p, from: wave, to: mint }),
    paint.arc({
      ...dial,
      radius: 487,
      thickness: 9,
      progress: p,
      from: wave,
      to: ice,
      segments: 100,
      gap: 0.19,
    }),
  );
  if (p > 0.8)
    shades.push(
      paint.arc({
        ...dial,
        radius: 516,
        thickness: 22,
        progress: (p - 0.8) * 5,
        from: orange,
        to: amber,
        start: dial.start + 0.8 * dial.sweep,
        sweep: dial.sweep * 0.2,
      }),
    );
  lines.push(radial(512, 110, 17, p, [0.03, 0.1, 0.14, 1]), radial(512, 110, 9, p, ice));
  for (let i = 0; i < 15; i++) {
    const color = i / 15 >= p ? dim : i < 9 ? mint : i < 12 ? amber : orange;
    const x = 925 + i * 48;
    if (i / 15 < p)
      shades.push(
        paint.gradient(
          { x: x - 28, y: 37, width: 93, height: 79 },
          [color[0], color[1], color[2], 0.2],
          [0, 0, 0, 0],
          "radial",
        ),
      );
    lines.push({ ...bar(x, 68, 37, 17, color), radius: 4 });
  }
  number(String(speed), 1270, 617, 240, ice, "center", 161);
  number(String(Math.ceil(speed / 54)), 1276, 944, 93, color);
  number(String(Math.round(p * 10000)).padStart(4, "0"), 1239, 1194, 47, color);
  text("RPM", 1335, 1201, 21, ash);
}

export function instrumentPanel(device: GPUDevice, memory: Memory) {
  const batch = new SpriteBatch(device, "rgba8unorm", "linear", memory);
  const paint = new VectorPaint(batch);
  const atlas = new TextAtlas(device, 1536, 1, memory);
  const textures = new SpriteTextures(device, memory);
  const art = iconAtlas(textures, { course, chassis }, 24);
  const badges = iconAtlas(
    textures,
    {
      emblem: "M0 19 L13 3 H19 L6 19Z M9 19 L18 8 L24 19 H19 L17 16 L15 19Z",
      pulse: "M0 12 H5 L8 5 L12 17 L15 9 L17 12 H24 V14 H16 L15 13 L12 21 L8 10 L6 14 H0Z",
      sun: "M11 1H13V4H11Z M11 20H13V23H11Z M1 11H4V13H1Z M20 11H23V13H20Z M4 5L5 4L8 7L7 8Z M17 7L19 4L20 5L18 8Z M17 17L18 16L21 19L20 20Z M4 19L7 16L8 17L5 20Z M12 6A6 6 0 1 0 12 18A6 6 0 1 0 12 6Z",
    },
    4,
  );
  const back: Sprite[] = [
    {
      x: 0,
      y: 0,
      width: 2560,
      height: 1440,
      texture: textures.paint("Instrument plate", 1280, 720, plate),
    },
    art.icon("course", 81, 329, 576),
    art.icon("chassis", 1896, 313, 540),
    { ...badges.icon("emblem", 96, 48, 64), color: mint },
    { ...badges.icon("pulse", 109, 1353, 44), color: mint },
    { ...badges.icon("sun", 2295, 1354, 40), color: amber },
  ];
  const base = lettering(atlas),
    shapes: Sprite[] = [],
    shades: Sprite[] = [];
  frame(base, shapes);
  telemetry(base, shapes, paint, shades);
  scale(base, shapes, paint, shades);
  return {
    draw(encoder: GPUCommandEncoder, target: GPUTextureView, speed: number) {
      const run = lettering(atlas),
        marks: Sprite[] = [],
        fills: Sprite[] = [];
      motion(run, marks, paint, fills, speed);
      return batch.render(
        encoder,
        target,
        2560,
        1440,
        [...back, ...shades, ...fills, ...shapes, ...marks, ...base.captions, ...run.captions],
        { clear: [0, 0, 0, 1] },
      );
    },
    destroy() {
      textures.destroy();
      batch.destroy();
      atlas.destroy();
    },
  };
}
