import { glow, halo, line, oval, type Pen, path, star, wash } from "./paint.ts";

const ink = "#291939";
const bronze = "#74332e";

function fins(c: Pen, wave: number) {
  const fur = wash(c, 32, 69, 51, 141, ["#c37b40", "#823f24", "#421c33"]);
  const tail = 115 + wave * 17;
  path(
    c,
    `M85 99 Q57 103 30 ${tail - 8} Q7 ${tail - 22} 5 ${tail - 10} Q6 ${tail + 13} 51 128 Q68 133 83 129Z`,
    fur,
    ink,
    3,
  );
  line(c, `M14 ${tail - 10}Q33 ${tail + 3} 45 ${tail - 4}`, "#efac67", 2);
  const foot = 141 + wave * 9;
  path(
    c,
    `M88 116 Q75 115 60 ${foot - 6} Q36 ${foot - 4} 40 ${foot + 9}
  C40 ${foot + 15} 64 ${foot + 14} 74 ${foot + 8} L96 128Z`,
    fur,
    ink,
    3,
  );
  for (let i = 0; i < 3; i++) oval(c, 46 + i * 7, foot + 4, 2.6, 3.7, "#f48a71", 0.3);
  oval(c, 64, foot, 5.7, 4.2, "#f8856b", -0.34);
  const gold = wash(c, 116, 78, 87, 140, ["#ffed8b", "#ffa838", "#e25928", "#903138"]);
  oval(c, 96, 108, 41, 32, gold, -0.33, ink, 3.7);
  path(c, "M78 82 Q69 118 101 138 L90 142 Q54 124 69 88Z", "#0b5470", ink, 2);
  path(c, "M70 99 L77 93 L85 108 L76 115 L68 113Z", "#ffca41", bronze, 2);
  line(c, "M67 121Q72 132 85 134", "#ffad5f", 2);
  oval(
    c,
    65,
    83,
    14,
    29,
    wash(c, 44, 58, 67, 111, ["#b2ffeb", "#13ccd7", "#076487"]),
    0.43,
    ink,
    3.4,
  );
  line(c, "M52 78 Q60 58 68 61", "#e3fff4", 3.5);
  line(c, "M52 93 Q59 102 72 100", "#0b4161", 4);
}

function scarf(c: Pen, wave: number) {
  const tip = 62 - wave * 9;
  const tones = wash(c, 26, 45, 44, 92, ["#ff9883", "#fb3a3a", "#b40e45"]);
  path(
    c,
    `M93 91 Q66 43 37 ${tip - 9} L12 ${tip - 17} L23 ${tip + 1} L12 ${tip + 10}
  Q35 ${tip + 20} 57 ${tip + 9} Q66 ${tip + 5} 77 101Z`,
    tones,
    ink,
    2.8,
  );
  line(c, `M22 ${tip - 11}L37 ${tip - 4} Q57 ${tip - 7} 67 68`, "#ffbb83", 2.3);
  path(
    c,
    `M85 99 Q65 68 33 ${tip + 22} L47 ${tip + 27} L45 ${tip + 35} Q62 ${tip + 26} 73 103Z`,
    "#d91845",
    ink,
    2.6,
  );
  oval(c, 96, 102, 12, 36, tones, -0.66, ink, 3);
}

function mask(c: Pen) {
  const brass = wash(c, 126, 29, 152, 139, ["#fff28a", "#ffa537", "#d36620", "#9b3630"]);
  oval(c, 129, 83, 62, 60, brass, 0, ink, 4);
  line(c, "M78 60 Q104 6 158 32", "#ffffbe", 3.6);
  oval(c, 133, 81, 54.5, 53.5, "#5e2634", 0, bronze, 2);
  oval(
    c,
    136,
    80,
    53,
    51,
    wash(c, 125, 35, 154, 126, ["#89fff8", "#2eb4e1", "#0761ad", "#032e68"]),
    0,
    ink,
    3,
  );
  line(c, "M87 91 C99 145 172 140 186 97", "#ffae45", 2.5);
  line(c, "M96 52 Q123 19 166 43", "#dbfff3", 3.2);
  oval(c, 89, 49, 3.7, 4.8, "#ffe881", 0.7, bronze, 1);
  oval(c, 154, 136, 4.7, 2.8, "#ffcf52", -0.3, bronze, 1);
}

function eye(c: Pen, x: number, y: number, blink: boolean) {
  if (blink) {
    line(c, `M${x - 6} ${y + 1} q6 4 12 -1`, ink, 3.6);
    return;
  }
  oval(c, x, y, 6, 8.4, wash(c, x, y - 6, x, y + 6, ["#17122d", "#431828"]), 0, ink, 1.4);
  oval(c, x - 1.8, y - 3.6, 2.9, 3.1, "#ffffff");
  oval(c, x + 2.1, y + 4.1, 1.5, 1.6, "#ffcd9b");
}

function face(c: Pen, blink: boolean) {
  const fur = wash(c, 127, 40, 144, 119, ["#e98b42", "#ba5524", "#743329", "#4e2332"]);
  oval(c, 160, 58, 13, 13, fur, 0, ink, 2.6);
  oval(c, 161, 57, 7, 7, "#ff9577");
  oval(c, 111, 60, 14.5, 14.5, fur, 0, ink, 2.6);
  oval(c, 111, 60, 8, 8, "#fd9775", 0.2, bronze, 1.7);
  path(
    c,
    "M101 79 Q110 50 134 51 L131 46 Q138 46 144 51 Q151 49 158 52 L152 54 C171 58 181 71 181 92 C180 113 163 125 142 125 C101 124 90 100 101 79Z",
    fur,
    ink,
    2.6,
  );
  line(c, "M115 62 Q122 56 130 56", "#ffbb66", 2.6);
  path(
    c,
    "M102 89 Q107 65 127 69 C137 69 144 84 151 74 Q163 62 173 78 Q177 83 178 90 C184 102 167 124 139 124 C110 121 93 104 102 89Z",
    wash(c, 136, 80, 138, 124, ["#ffdb98", "#fff3c7", "#ffaa6a"]),
  );
  for (const [x, y] of [
    [127, 85],
    [165, 82],
  ]) {
    eye(c, x, y, blink);
    line(c, `M${x - 4} ${y - 14} q3 -3 7 -2`, bronze, 1.9);
  }
  oval(c, 114, 95, 7.8, 4.6, "#ff8977");
  oval(c, 174.5, 91, 5.7, 4.3, "#ff8977");
  path(c, "M135 99 Q146 89 158 99 Q147 124 135 99Z", "#842337", ink, 2);
  oval(c, 147, 105, 5.6, 3, "#ff8976");
  const cream = "#fff6d5";
  oval(c, 138, 96, 11.6, 7.8, cream);
  oval(c, 155, 95, 10.8, 7.4, cream);
  line(c, "M130 97 Q135 110 146 97 Q156 107 164 95", ink, 1.9);
  path(c, "M140 90 Q146 86 153 89 Q156 92 148 96 Q145 98 140 93Z", ink, ink, 1.4);
  oval(c, 144, 90, 2.7, 1.2, "#ffe2bd");
  for (const [x, y] of [
    [131, 94],
    [135, 96],
    [159, 92],
    [161, 96],
  ])
    oval(c, x, y, 0.94, 1, bronze);
}

function glass(c: Pen) {
  oval(
    c,
    136,
    80,
    53,
    51,
    halo(c, 143, 83, 60, ["#92ebfe00", "#afffff00", "#36c2ee6a"]),
    0,
    "#75fff7",
    2.2,
  );
  path(c, "M93 74 Q90 58 108 45 C119 39 121 48 111 53 Q104 58 99 72Z", "#fffceecc");
  oval(c, 126, 42, 4.3, 3.4, "#fffee4");
  line(c, "M173 49 Q195 75 178 102", "#e1ffff", 3.6);
  line(c, "M167 115 Q149 127 129 123", "#9cfff1", 2.6);
  star(c, 181, 56, 5.4, 8.6, "#fffce0");
  const gold = wash(c, 77, 65, 81, 106, ["#fff8b4", "#ffc131", "#c05223"]);
  oval(c, 76, 85, 16, 21, gold, 0.15, ink, 3);
  oval(c, 74, 84, 9, 14, "#174461", 0.15, bronze, 2);
  oval(c, 73, 83, 5, 9, "#50ffdc", 0.15, "#15a8c9", 1.8);
  line(c, "M67 73 Q70 68 75 68", "#fffbd5", 2.5);
  line(c, "M110 29 L106 20", ink, 8);
  line(c, "M110 29 L106 20", "#ffab33", 4);
  oval(c, 105, 17, 9, 9, "#ffa62d", 0, bronze, 2.8);
  glow(c, 105, 17, 16, "#fffba4f2");
  oval(c, 105, 16, 6.3, 6.4, "#fffdab");
  oval(c, 103, 15, 3.1, 3.2, "#fff");
}

function flipper(c: Pen, wave: number) {
  c.save();
  c.translate(102, 125);
  c.rotate(-0.26 + wave * 0.39);
  const fur = wash(c, 21, -2, 25, 19, ["#bf6931", "#683136", "#361938"]);
  path(c, "M7 -5 C21 -10 45 -11 49 -1 C51 12 35 17 15 16 L4 11Z", fur, ink, 2.6);
  line(c, "M46 1 L41 2 M44 6 L39 6", ink, 1.6);
  const suit = wash(c, 0, -6, 3, 16, ["#ffdf5c", "#ff8624", "#cf4025"]);
  path(c, "M-13 2 Q-9 -9 12 -7 Q21 0 16 15 Q-7 18 -13 9", suit, ink, 3);
  line(c, "M10 -6 Q16 3 12 14", "#ffed86", 3);
  line(c, "M-9 2 Q-7 -2 2 -3", "#fffed5", 2);
  c.restore();
}

export function otter(c: Pen, phase: number, blink = false) {
  const wave = Math.sin(phase);
  fins(c, wave);
  scarf(c, wave);
  mask(c);
  face(c, blink);
  glass(c);
  flipper(c, Math.sin(phase + 0.7));
}
