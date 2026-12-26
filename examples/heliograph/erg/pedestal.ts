import { Frame, iron, ivory, tau, windowpane } from "../solar/frame.ts";
import { bronze, carbon, ice, linen, mint, sides, teal, type Yard } from "./yard.ts";

function rotunda() {
  const d = new Frame();
  d.drum([0, -52, 242], 85, 104, teal, 61, 24);
  d.drum([0, -1, 242], 77, 5, carbon, 83, 32);
  d.drum([0, 3.33, 242], 83, 3.77, linen, 74, 32);
  d.drum([0, 10.12, 242], 69, 10, windowpane, 69, 32);
  d.drum([0, 16.41, 242], 79, 3.22, teal, 75, 32);
  d.drum([0, 19, 242], 74, 2.4, bronze, 74, 32);
  d.drum([0, 25, 242], 58, 11, iron, 63, 32);
  d.drum([0, 32.447, 242], 66, 4.039, ivory, 62, 32);
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32;
    const x = Math.sin(a),
      z = Math.cos(a);
    d.block([69 * x, 10.16, 242 + 69 * z], [1.056, 10.388, 2.68], bronze, 0, [0, a, 0]);
    d.block([66 * x, 27, 242 + 66 * z], [3.266, 11.1, 8.135], i % 4 ? iron : mint, 0, [0.59, a, 0]);
    if (i % 2) continue;
    d.hull(
      [
        [-55, 81 * x, 242 + 81 * z, 6, 6],
        [-6, 70 * x, 242 + 70 * z, 6.2, 5.9],
        [-2, 75 * x, 242 + 75 * z, 6.63, 6.75],
      ],
      mint,
    );
    d.block([80 * x, 16.34, 242 + 80 * z], [7.862, 1.314, 2.677], ice, 0, [0, a, 0]);
  }
  return d.finish();
}
function outworks() {
  const d = new Frame();
  for (const s of sides) {
    d.hull(
      [
        [-117, s * 91, 258, 44, 74],
        [-16, s * 98, 247, 36, 79],
        [5, s * 96, 246, 37, 81],
      ],
      carbon,
    );
    d.hull(
      [
        [-52, s * 109, 198, 25, 30],
        [-14, s * 112, 192, 29, 37],
        [-8, s * 111, 195, 29, 32],
      ],
      ivory,
    );
    d.hull(
      [
        [5, s * 96, 246, 41, 85],
        [12, s * 96, 249, 36, 73],
        [23, s * 88, 253, 32, 66],
      ],
      mint,
    );
    d.hull(
      [
        [10, s * 112, 191, 21, 25],
        [23, s * 112, 210, 16, 25],
        [41, s * 106, 221, 17, 27],
      ],
      teal,
    );
    d.drum([s * 112, 3, 190], 25, 16, carbon, 23, 12);
    d.drum([s * 112, 13.37, 190], 23, 4.8, bronze, 22, 12);
    d.drum([s * 112, 16.4, 190], 18, 1.314, ice, 18, 14);
    d.drum([s * 112, 18.547, 190], 19, 3.114, teal, 17, 14);
    d.drum([s * 112, 23, 190], 12, 7, windowpane, 14, 12);
    d.drum([s * 112, 29.7, 190], 16, 6.714, linen, 13, 12);
  }
  return d.finish();
}
export function pedestal(site: Yard) {
  site.add(rotunda());
  site.add(outworks());
}
