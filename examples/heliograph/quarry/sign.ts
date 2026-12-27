import type { Color } from "@crystal/geometry";
import { Draft } from "./draft.ts";

// Single-stroke industrial lettering in a four by six grid, facing +Z.
const letters: Record<string, string> = {
  "0": "100105163645413010",
  "1": "012026 0646",
  "2": "0110304142050646",
  "3": "0040224445361605 1233",
  "4": "3036 30400444",
  "5": "400003334445361605",
  "6": "401001051636444303",
  "7": "00401216",
  "8": "100102133342413010 1304051636454433",
  "9": "063645411001021343",
  A: "06104046 0333",
  C: "41100105163645",
  E: "40000646 0333",
  H: "0006 4046 0343",
  I: "0040 2026 0646",
  L: "000646",
  N: "06004640",
  O: "100105163645413010",
  Q: "100105163645413010 2446",
  R: "06003041423303 2346",
  S: "4110010213334445361605",
  T: "0040 2026",
  V: "002640",
  X: "0046 4006",
  "-": "0343",
};
export function sign(text: string, height: number, color: Color) {
  const d = new Draft();
  const k = height / 6;
  const first = -(text.length - 1) * 3.39 - 2;
  for (const [index, char] of Array.from(text).entries()) {
    let depth = 0.089;
    for (const stroke of letters[char].split(" ")) {
      for (let j = 2; j < stroke.length; j += 2) {
        const x = Number(stroke[j - 2]),
          y = Number(stroke[j - 1]),
          u = Number(stroke[j]),
          v = Number(stroke[j + 1]);
        const length = Math.hypot(u - x, v - y);
        if (!length) continue;
        // Lap each strip over its predecessor, including crossbars.
        depth += 0.016;
        d.block(
          [(first + 6.78 * index + (x + u) / 2) * k, (3 - (v + y) / 2) * k, 0],
          [(length + 0.413) * k, 1.16 * k, depth * k],
          color,
          [0, 0, Math.atan2(y - v, u - x)],
        );
      }
    }
  }
  return d.mesh();
}
