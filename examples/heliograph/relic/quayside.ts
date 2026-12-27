import { warm } from "./lamps.ts";
import {
  amber,
  ash,
  bone,
  cement,
  Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  type Yard,
} from "./yard.ts";

function diesels(f: Frame) {
  for (let i = 0; i < 6; i++) {
    const x = 974 + i * 28.4;
    f.block([x, 113, 315], [21.31, 35.1, 4.83], ash);
    f.block([x, 119, 312], [18.1, 16.13, 3.33], sea);
    f.block([x, 115, 311], [18.13, 3.76, 4.23], ore);
    f.block([x - 12.1, 115, 314], [4.13, 41.16, 7.78], cement);
    f.block([x, 131, 311], [24.1, 5.43, 12.36], rust);
    f.block([x, 132, 304], [13, 1.13, 2.3], amber);
    f.block([x, 78, 284], [20.51, 23.33, 2.31], ore);
    f.block([x, 79, 283], [13.2, 15.32, 3.21], iron);
    f.block([x, 87, 282], [22.1, 2.92, 6.89], jade);
    f.drum([x, 146, 348], 9, 5.73, slate, 8.92, 13);
    f.drum([x, 150, 348], 7.84, 3.13, ash, 7.52, 13);
  }
  for (const s of sides) {
    f.block([1046 + s * 64, 142, 334], [12.34, 9.11, 36.31], ore);
    f.block([1047, 66, 278 + s * 16], [214, 4.31, 1.41], ash);
  }
  f.block([1046, 141, 315], [181, 4.68, 8.32], ochre);
  f.block([1046, 96, 314], [181, 6.79, 12.42], iron);
  f.block([1046, 93, 286], [199, 3.17, 5.7], bone);
  f.block([1046, 62, 257], [221, 5.17, 4.14], rust);
  for (let i = 0; i < 15; i++) f.block([949 + i * 14, 49, 256], [4.2, 27.81, 4.94], slate);
}
function moorings(f: Frame) {
  for (const z of [269, 309]) f.block([1314, 43.2, z], [344, 1.76, 2.9], ash);
  for (let i = 0; i < 18; i++) {
    const x = 1156 + i * 19.11;
    f.block([x, 28, 265], [5.2, 31, 7.21], cement);
    f.block([x, 40, 264], [6.14, 4.3, 8.71], ochre);
    f.drum([x, 45, 270], 2.2, 6.44, iron, 1.8, 8);
    f.drum([x, 49, 270], 2.91, 1.92, jade, 2.84, 8);
  }
  for (let i = 0; i < 5; i++) {
    const x = 1287 + i * 22;
    f.block([x, 76, 331], [15, 35.42, 4.8], rust);
    f.block([x, 75, 329], [9.42, 23, 3.17], ash);
    f.block([x, 89, 326], [18.31, 3.2, 12.31], jade);
    f.block([x, 87, 322], [11.5, 1.25, 3], amber);
  }
  f.block([1333, 95, 351], [119, 3.78, 48], slate);
  f.block([1333, 93, 329], [121, 2.42, 7], ochre);
  f.block([1198, 135, 362], [74, 29.23, 6], sea);
  f.block([1198, 123, 359], [79, 6.74, 11], ore);
  f.block([1198, 154, 362], [84, 6.92, 12], rust);
  for (const d of sides) {
    f.block([1198 + d * 36, 117, 373], [11, 72.14, 37], bone);
    f.block([1198 + d * 41, 124, 365], [8.13, 46.34, 12.52], jade);
  }
}
export function quayside(yard: Yard) {
  const f = new Frame();
  diesels(f);
  moorings(f);
  yard.lamp([1078, 121, 282], warm, 104);
  yard.lamp([1331, 94, 291], warm, 101);
  yard.add(f.finish());
}
