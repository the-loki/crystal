import { type Color, surface } from "@crystal/geometry";
import { sign } from "../quarry/sign.ts";
import {
  amber,
  coal,
  concrete,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  ramp,
} from "../solar/frame.ts";
import { mount, type Port, portSite, signs } from "./site.ts";
import { crown, ribs, skin } from "./vault.ts";

const trim: Color = [0.096, 0.269, 0.301, 0.9];
const bulkhead: Color = [0.662, 0.655, 0.602, 0.9];
function walls() {
  const d = new Frame();
  for (const s of signs) {
    d.hull(
      [
        [-0.614, 26.74 * s, 54, 2.976, 23.273],
        [1.934, 26.67 * s, 54, 2.817, 23.167],
        [9.63, 25.764 * s, 54, 1.883, 22.753],
      ],
      concrete,
    );
    d.hull(
      [
        [8.766, 25.953 * s, 54, 1.791, 22.824],
        [12.881, 25.518 * s, 54, 1.668, 22.957],
      ],
      glass,
    );
    d.hull(
      [
        [11.869, 25.537 * s, 54, 2.243, 23.663],
        [12.591, 25.421 * s, 54, 2.189, 23.59],
      ],
      iron,
    );
    d.hull(
      [
        [1.782, 27.812 * s, 54, 1.714, 24.51],
        [3.169, 27.694 * s, 54, 1.671, 24.21],
        [3.81, 27.554 * s, 54, 1.553, 23.92],
      ],
      trim,
    );
    for (const e of signs) {
      const z = 54 + 22 * e;
      d.hull(
        [
          [-0.49, 21.791 * s, z, 8.358, 3.711],
          [1.846, 21.988 * s, z, 8.303, 3.472],
          [10.713, 19.448 * s, z, 6.187, 3.057],
          [14.476, 18.57 * s, z, 5.871, 2.756],
        ],
        iron,
      );
      d.hull(
        [
          [0.179, 21.789 * s, z + 3.283 * e, 7.082, 1.553],
          [2.544, 21.816 * s, z + 3.317 * e, 6.847, 1.344],
          [11.35, 19.949 * s, z + 3.326 * e, 5.782, 1.161],
        ],
        ivory,
      );
      d.hull(
        [
          [2.273, 21.89 * s, z + 3.423 * e, 6.831, 1.423],
          [3.43, 21.83 * s, z + 3.457 * e, 6.607, 1.415],
        ],
        orange,
      );
      d.hull(
        [
          [4.395, 21.461 * s, z + 3.291 * e, 6.49, 1.514],
          [7.567, 20.667 * s, z + 3.283 * e, 6.441, 1.523],
        ],
        glass,
      );
      d.block([13.941 * s, 6.31, z + 2.521 * e], [1.46, 12.942, 1.331], coal, 0.173);
      d.block([13.632 * s, 6.171, z + 3.201 * e], [0.234, 11.342, 0.281], amber, 0.096);
    }
  }
  return d.finish();
}
function portal() {
  const d = new Frame();
  for (const s of signs) {
    const z = 54 + s * 23.431;
    d.add(
      surface(
        46,
        1,
        (u, v) => {
          const x = (2 * u - 1) * s * 23.92;
          return [x, 12.836 + v * (crown(x) - 12.838), z];
        },
        trim,
      ),
    );
    d.add(
      surface(
        46,
        1,
        (u, v) => {
          const x = (1 - 2 * u) * s * 23.92;
          return [x, 12.836 + v * (crown(x) - 12.838), z - 1.48 * s];
        },
        iron,
      ),
    );
    d.block([0, 13.243, z], [35.14, 1.195, 3.214], iron, 0.121);
    d.block([0, 13.754, z + 1.589 * s], [35.786, 0.431, 0.824], ivory, 0.121);
    d.block([0, 12.726, z + 1.617 * s], [26.549, 0.382, 0.411], coal);
    for (let j = -2; j <= 2; j++)
      d.block([j * 5.36, 12.639, z + 1.864 * s], [4.263, 0.088, 0.164], frost);
    d.block([0, 15.748, z + 1.129 * s], [27.98, 3.54, 2.412], coal, 0.078);
    d.block([0, 15.772, z + 2.351 * s], [26.786, 3.31, 0.237], iron, 0.114);
    d.add(sign("SECTOR-07", 1.638, ivory), [0, 15.711, z + 2.576 * s], [0, s > 0 ? 0 : Math.PI, 0]);
    for (const e of signs) {
      for (let j = 0; j < 3; j++)
        d.block(
          [(10.129 + j * 0.721) * e, 15.76, z + 2.469 * s],
          [0.438, 1.957, 0.138],
          orange,
          0,
          [0, 0, s * 0.218],
        );
      d.beam(
        [e * 16.245, 12.851, z + 1.419 * s],
        [e * 20.774, 16.61, z + 0.716 * s],
        0.753,
        0.839,
        orange,
      );
    }
  }
  return d.finish();
}
function door() {
  const d = new Frame();
  d.block([0, 6.246, 0], [13.632, 12.771, 0.563], iron);
  for (const s of signs) {
    d.block([6.632 * s, 6.174, 0], [0.321, 12.827, 0.686], orange);
    for (let i = 0; i < 5; i++) {
      const x = 2.589 * (i - 2);
      d.block([x, 5.75, 0.328 * s], [2.532, 10.761, 0.173], bulkhead);
      d.block([x, 3.672, 0.412 * s], [2.557, 1.141, 0.15], glass);
      d.block([x, 2.764, 0.452 * s], [2.505, 0.455, 0.116], orange);
      d.block([x, 11.741, 0.417 * s], [2.536, 0.88, 0.171], iron);
    }
    d.block([0, 0.031, 0.416 * s], [12.497, 0.153, 0.106], coal);
  }
  return d.finish();
}
export function hangar(port: Port) {
  port.add(walls());
  port.add(skin());
  port.add(portal());
  port.add(ribs(), undefined, { range: 650 });
  const leaves = signs.flatMap((side) => signs.map(() => mount(0, -0.012, 54 + side * 22)));
  port.add(door(), leaves, { moving: true });
  return (x: number, y: number, z: number, active: number) => {
    const distance = Math.hypot(
      x - portSite[0],
      y - portSite[1] - 4,
      Math.max(0, Math.abs(z - portSite[2] - 54) - 22),
    );
    const travel = Math.max(1 - ramp(distance, 38, 168), ramp(active));
    for (const [i, item] of leaves.entries())
      item.model[12] = portSite[0] + signs[i % 2] * (6.826 + 13.168 * travel);
  };
}
