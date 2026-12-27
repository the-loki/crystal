import { lathe } from "@crystal/geometry";
import type { Vec3 } from "@crystal/renderer";
import {
  carbon,
  chalk,
  copper,
  cyan,
  ivory,
  ochre,
  origin,
  Parts,
  type Place,
  path,
  pose,
  steel,
  tau,
  tide,
  vermilion,
} from "./parts.ts";

function bollards(deck: Parts) {
  for (let i = 0; i < 16; i++) {
    const a = (tau * (i + 0.5)) / 16;
    const at = (r: number, h: number): Vec3 => [Math.sin(a) * r, h, Math.cos(a) * r];
    deck.block(at(44.8, 5.25), [6.2, 1.32, 3.85], chalk, "enamel", [0, a, 0], 0.42);
    deck.block(at(46.55, 2.6), [5, 5, 2.2], carbon, "alloy", [0, a, 0], 0.4);
    deck.block(at(47.72, 3.5), [4.6, 0.78, 0.15], vermilion, "enamel", [0, a, 0]);
    deck.block(at(45.6, 6.08), [4.7, 0.37, 0.75], cyan, "lamp", [0, a, 0]);
    deck.drum(at(44.2, 6.16), 0.76, 0.94, steel, "alloy", 0.64, 12);
    deck.drum(at(44.2, 6.7), 0.88, 0.28, copper, "alloy", 0.9, 12);
    for (const y of [5.99, 6.89]) {
      deck.line(
        path(8, (t) => {
          const b = a + (tau / 16) * (0.26 + t * 0.48);
          return [Math.sin(b) * 45.15, y, Math.cos(b) * 45.15];
        }),
        0.085,
        y > 6 ? ochre : steel,
      );
    }
    for (const d of [0.26, 0.5, 0.74]) {
      const x = Math.sin(a + (tau / 16) * d) * 45.15,
        z = Math.cos(a + (tau / 16) * d) * 45.15;
      deck.line(
        [
          [x, 5, z],
          [x, 6.9, z],
        ],
        0.092,
        steel,
      );
    }
  }
}

export function dock(place: Place) {
  const deck = new Parts();
  deck.drum([0, 1, 0], 40, 5, carbon, "alloy", 45, 96);
  deck.add(
    "enamel",
    lathe(
      [
        [42, 0.9],
        [43.6, 1.2],
        [45, 2.6],
        [45.8, 3.4],
        [45.8, 4.38],
        [45, 4.9],
        [43, 5.1],
      ],
      96,
    ),
    ivory,
  );
  deck.ring([0, 2.6, 0], 45, 0.42, vermilion, "enamel");
  deck.ring([0, 1.2, 0], 43.8, 0.36, copper);
  deck.drum([0, 4.15, 0], 45.3, 1.9, steel, "alloy", 45.32, 96);
  deck.drum([0, 5.1, 0], 43.65, 0.36, ivory, "dial", 43.5, 128);
  deck.add(
    "alloy",
    lathe(
      [
        [9.45, 5.29],
        [9, 5.66],
        [8.46, 5.75],
        [7.65, 5.71],
        [6.85, 5.31],
      ],
      64,
    ),
    carbon,
  );
  deck.ring([0, 5.79, 0], 8.4, 0.118, cyan, "lamp");
  deck.drum([0, 5.33, 0], 7.05, 0.18, tide, "visor", 6.9, 72);
  deck.ring([0, 5.5, 0], 3.7, 0.16, cyan, "lamp");
  deck.ring([0, 5.51, 0], 6.78, 0.15, copper);
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    deck.block([12 * Math.sin(a), 5.37, 12 * Math.cos(a)], [0.48, 0.19, 3.35], cyan, "lamp", [
      0,
      a,
      0,
    ]);
  }
  bollards(deck);
  place("dock", deck, [pose()]);
}

export function bridge(place: Place, id: string, x: number, z: number, start: number, end: number) {
  const length = Math.hypot(x, z);
  const span = length - start - end;
  const unit = (start + span * 0.5) / length;
  const kit = new Parts();
  kit.block([0, 3.97, 0], [11, 2.34, span], carbon, "alloy", origin, 0.42);
  kit.block([0, 5.12, 0], [10.3, 0.32, span - 0.16], ivory);
  for (const side of [-1, 1]) {
    kit.block([side * 4.95, 5.49, 0], [0.36, 0.55, span - 0.48], vermilion);
    for (const y of [6, 6.63]) kit.block([side * 4.95, y, 0], [0.12, 0.12, span], steel, "alloy");
    kit.block([side * 5.63, 4.49, 0], [0.74, 0.74, span], copper, "alloy");
    for (let i = -span * 0.5 + 0.3; i < span * 0.5 - 0.3; i += 3.25)
      kit.block([side * 4.95, 6, i], [0.11, 1.37, 0.11], carbon, "alloy");
  }
  for (let i = -span * 0.5 + 10; i < span * 0.5; i += 22) {
    kit.drum([0, 0.7, i], 3.3, 5, steel, "alloy");
    kit.drum([0, 0.64, i], 5, 2, chalk, "enamel", 4.6);
    kit.ring([0, 1.32, i], 4.92, 0.2, ochre, "enamel");
  }
  place(id, kit, [pose([x * unit, 0, z * unit], Math.atan2(x, z))]);
}
