import {
  at,
  blossom,
  dot,
  gold,
  type Ink,
  ivory,
  navy,
  path,
  red,
  teal,
  text,
  wine,
} from "./art.ts";

const cream = "#fbe0a0",
  ink = "#291624",
  pink = "#ff8a73";

function head(c: Ink) {
  path(
    c,
    "M-150 -68 Q-165 -203 -114 -183 L-39 -139 Q-4 -145 37 -142 L112 -181 Q166 -194 147 -63 Q185 23 108 57 Q12 92 -88 64 Q-184 42 -150 -68",
    ivory,
    ink,
    11,
  );
  path(c, "M-148 -61 Q-161 -192 -114 -178 L-45 -137 Q-100 -130 -148 -61", red);
  path(c, "M144 -72 Q153 -184 117 -178 L42 -139 Q93 -126 144 -72", navy);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    path(c, "M94 -134 Q144 -194 130 -96 Q114 -124 94 -134", pink, ink, 4);
    path(c, "M34 -41 Q69 -88 95 -49 Q62 -64 34 -41", ink, ink, 6);
    path(c, "M52 -15 Q86 -29 96 -11 Q82 11 52 -15", pink);
    path(c, "M95 1 L148 -10 M94 12 L141 21 M87 21 L122 38", "", ink, 5);
    c.restore();
  }
  path(c, "M-27 -136 Q-13 -49 0 -104 Q13 -49 27 -136", red);
  path(c, "M-29 -127 Q-39 -99 -23 -97 L-27 -128 M29 -127 Q39 -99 23 -97 L27 -128", navy);
  path(c, "M-33 -5 Q0 11 32 -5 Q24 46 -1 43 Q-27 41 -33 -5", red, ink, 6);
  path(c, "M-16 -35 Q-8 -44 16 -35 Q2 -10 -16 -35", red, ink, 5);
  path(c, "M0 -24 Q-7 5 -36 -7 M0 -24 Q8 5 36 -7", "", ink, 6);
}

function bell(c: Ink) {
  path(c, "M-101 62 Q-40 82 105 57 L119 86 Q23 124 -109 95Z", red, ink, 7);
  path(c, "M-88 74 Q-10 100 91 70", "", pink, 4);
  dot(c, 0, 106, 37, gold, ink, 6);
  dot(c, -11, 91, 11, ivory);
  path(c, "M-36 102 H35 M0 123 V141", "", ink, 7);
  dot(c, 0, 120, 8, ink);
}

function paw(c: Ink) {
  path(c, "M-48 124 Q-82 79 -55 1 C-38 -51 35 -46 42 -12 Q83 8 56 64 Q61 135 6 165", cream, ink, 9);
  path(c, "M-59 32 Q-67 3 -31 -27 C-4 -49 44 -44 43 -10 Q76 1 58 38 Q11 66 -59 32", ivory, ink, 7);
  path(c, "M-21 1 Q-28 18 -19 34 M17 -8 Q9 2 18 35", "", ink, 6);
  path(c, "M-65 60 Q-21 83 58 61 L53 90 Q-5 110 -68 87Z", red, ink, 6);
  at(c, 4, 85, 0.6, 0.13, blossom);
}

function coin(c: Ink) {
  path(c, "M-63 45 Q-72 -37 -49 -85 Q-8 -125 46 -93 Q77 -75 60 52 Q-1 91 -63 45", gold, ink, 8);
  path(c, "M-50 42 Q-59 -34 -37 -76 Q-5 -109 36 -82 Q56 -66 49 39 Q7 70 -50 42", "", ivory, 6);
  text(c, "福", 0, -12, 77, wine);
}

export function cat(c: Ink) {
  path(c, "M-149 211 Q-174 135 -99 32 L105 19 Q178 109 159 211 Q-38 245 -149 211", cream, ink, 9);
  path(c, "M-80 190 Q-84 95 -1 101 Q70 89 98 204", ivory);
  at(c, 0, 0, 1, -0.09, head);
  bell(c);
  at(c, -174, -6, 0.95, -0.17, paw);
  at(c, 105, 151, 0.92, 0.21, coin);
  at(c, -77, 190, 0.62, 0.08, paw);
  at(c, 165, 162, 0.48, 0.43, paw);
  at(c, -176, 159, 1.3, 0.34, (c) => blossom(c, red));
  at(c, -139, 184, 0.83, 0.3, blossom);
  dot(c, -34, 141, 6, teal);
}
