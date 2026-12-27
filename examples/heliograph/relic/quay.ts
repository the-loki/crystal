import { multiply, transform } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { ice, warm } from "./lamps.ts";
import type { Build } from "./lift.ts";
import {
  amber,
  ash,
  bone,
  cement,
  Frame,
  iron,
  jade,
  model,
  ochre,
  ore,
  ramp,
  rust,
  sea,
  sides,
  slate,
  world,
  type Yard,
  yaw,
  zero,
} from "./yard.ts";

export function wharf(add: Build) {
  add([1209, 15, 309], [570, 54, 72], slate);
  add([1204, 36, 303], [571, 13, 75], cement);
  add([1186, 52, 329], [474, 14, 29], ore);
  add([1174, 53, 362], [427, 33, 55], slate);
  add([1047, 40, 276], [221, 48, 36], cement);
  add([1049, 66, 315], [202, 53, 61], slate);
  add([1046, 103, 350], [172, 73, 68], bone);
  add([1046, 139, 350], [178, 9, 72], sea);
  add([1183, 68, 341], [146, 52, 43], slate);
  add([1333, 68, 352], [113, 54, 41], sea);
  add([1407, 29, 349], [138, 58, 49], ash);
  add([1196, 123, 304], [95, 11, 80], ore);
  add([1196, 165, 272], [33, 18, 311], ore);
  add([1198, 182, 348], [49, 23, 78], ash);
  add([1198, 201, 277], [24, 68, 22], jade);
  add([1198, 226, 277], [36, 26, 29], ore);
  add([1198, 113, 397], [79, 102, 69], cement);

  add([1198, 179, 411], [79, 11, 34], bone);
}
export function unloaderHulls(hulls: Collider[]) {
  for (const s of sides)
    for (const d of sides)
      for (let j = 0; j < 3; j++) {
        hulls.push({
          center: world(1196 + s * (31 - j * 6), 61 + j * 32, 304 + d * (30 - j * 4)),
          size: [16, 37, 17],
          yaw,
        });
      }
  hulls.push({ center: world(1200, 118, 218), size: [14, 80, 16], yaw });
  hulls.push({ center: world(1200, 93, 218), size: [25, 22, 24], yaw });
}

function boom(f: Frame) {
  for (const s of sides) {
    const x = 1196 + 17 * s;
    f.block([x, 157, 271], [7.08, 5.76, 318], ochre);
    f.block([x, 181, 268], [4.8, 4.7, 310], bone);
    for (let i = 0; i < 21; i++) {
      const z = 116 + i * 14.5;
      const rib = x + s * (i % 2 ? 1.1 : 1.53);
      f.beam(
        [rib, i % 2 ? 158 : 181, z],
        [rib, i % 2 ? 181 : 158, z + 14.5],
        3.8,
        3.6,
        i % 3 ? rust : ochre,
      );
      f.block([x, 169, z], [3.42, 28.1, 3.14], ash);
      f.block([x + s * 3, 168, z + 7], [1.4, 5.6, 13], sea);
      if (s === 1 && i % 3 === 0) f.block([1196, 155, z], [42, 4.23, 2.81], iron);
    }
    for (const d of sides) {
      const sx = 1196 + s * 35,
        z = 304 + d * 36;
      f.beam([sx, 44, z], [x, 155, 304 + d * 18], 12.6, 11.17, ore);
      f.beam([sx + s * 5, 47, z], [x + s * 5, 147, 304 + d * 18], 5.87, 6.1, ochre);
      f.beam([sx + s, 83, z - d * 8], [x, 113, 304 - d * 21], 5.56, 4.36, sea);
      f.block([sx, 49, z], [19, 16.81, 21], iron);
      f.block([sx, 58, z], [18, 5.5, 19], bone);
      f.beam([x, 161, 304 + d * 22], [1198 + s * 9, 225, 277], 5.6, 5.7, rust);
    }
    f.block([x, 208, 277], [4.91, 56, 6], ochre);
    f.beam([1198 + s * 12, 230, 277], [x, 182, 119], 1.67, 1.67, iron);
    f.beam([1198 + s * 12, 230, 277], [x, 182, 178], 1.67, 1.67, iron);
    f.beam([1198 + s * 12, 230, 277], [x, 183, 412], 1.67, 1.67, iron);
    f.block([1198 + s * 22, 182, 347], [11, 13, 63], jade);
    f.block([1198 + s * 24, 183, 347], [11, 8, 52], sea);
  }
  f.block([1196, 167, 116], [47, 18, 15], jade);
  f.block([1196, 169, 107], [42, 7, 5], ash);
  f.block([1196, 169, 104], [26, 2, 2], amber);
  f.block([1198, 232, 277], [38, 7.73, 30], sea);
  f.block([1198, 238, 277], [40, 4.53, 32], ochre);
  f.block([1198, 241, 277], [8, 4, 14], amber);
  f.block([1198, 194, 362], [51, 6.2, 58], jade);
  f.block([1198, 197, 357], [52.12, 2.72, 49], ochre);
}

function trolley(f: Frame) {
  f.block([1200, 149, 218], [43.44, 14, 21], jade);
  f.block([1200, 143, 218], [45.62, 6, 23], iron);
  f.block([1213, 139, 218], [13.7, 10, 24.1], bone);
  f.block([1213, 138, 218], [14.56, 5, 24], sea);
}
function grab(yard: Yard) {
  const f = new Frame();
  f.block([1200, 100, 218], [21, 8, 14], ochre);
  for (const s of sides) {
    for (const d of sides)
      f.beam([1200 + s * 7, 146, 218 + d * 5], [1200 + s * 6, 98, 218 + d * 4], 0.91, 0.91, iron);
    const x = 1200 + s * 9;
    f.beam([x, 102, 218], [x + s * 3, 90, 218], 17, 3.6, rust);
    f.beam([x + s * 3, 90, 218], [1200 + s * 2, 82, 218], 16.6, 4.56, iron);
    f.block([1200, 94, 218 + s * 8], [15, 9, 4], ore);
  }
  const mesh = f.finish();
  const v = mesh.vertices;
  for (let i = 0; i < v.length; i += 12) {
    v[i + 6] = v[i] + v[i + 2] * 0.73;
    v[i + 7] = v[i + 1] + v[i + 2] * 0.19;
  }
  const bucket = yard.add(mesh, undefined, 2110);
  bucket.castShadow = false;
  const pivot = model(1200, 146, 218),
    offset = transform([-1200, -146, -218]);
  const [x, y, z] = world(1200, 97, 218);
  yard.animate((time, active, craft) => {
    const wash = 1 - ramp(Math.hypot(x - craft[0], y - craft[1], z - craft[2]), 67, 343);
    // Around 53 m of free cable gives a period close to 14.6 seconds.
    const tilt = (0.018 + active * 0.023 + wash * 0.031) * Math.sin(time * 0.431);
    bucket.instances[0].model = multiply(pivot, multiply(transform(zero, [tilt, 0, 0]), offset));
    bucket.revision++;
  });
}
export function unloader(yard: Yard) {
  const f = new Frame();
  boom(f);
  trolley(f);
  grab(yard);
  yard.lamp([1198, 131, 183], ice, 104);
  yard.lamp([1198, 252, 284], warm, 118);
  yard.add(f.finish());
}
