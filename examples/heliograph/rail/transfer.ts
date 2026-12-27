import { surface, transform } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { amber, Frame, iron, oxblood, saffron, sides, steel, zinc } from "./paint.ts";
import { slots, type Terminal } from "./terminal.ts";
import type { run } from "./traffic.ts";
import type { Yard } from "./yard.ts";

function spout() {
  const f = new Frame();
  f.drum([0, 1.777, 0], 1.584, 3.366, iron, 2.72, 12);
  f.drum([0, 0.428, 0], 1.774, 0.375, saffron, 1.972, 12);
  f.drum([0, 0.056, 0], 1.663, 0.299, steel, 1.847, 12);
  f.drum([0, 0.938, 0], 2.263, 0.388, oxblood, 2.283, 12);
  f.drum([0, 1.319, 0], 2.356, 0.416, steel, 2.296, 12);
  f.drum([0, 1.27, 0], 2.391, 0.16, amber, 2.369, 12);
  f.drum([0, 3.837, 0], 2.773, 1.212, steel, 2.773, 12);
  f.hull(
    [
      [1.761, 0, 0, 2.57, 2.57],
      [2.708, 0, 0, 3.66, 3.66],
      [3.413, 0, 0, 3.64, 3.64],
    ],
    oxblood,
    0.588,
  );
  for (const s of sides) {
    f.block([s * 3.424, 2.847, 0], [0.612, 0.832, 7.413], saffron);
    for (const t of sides) f.drum([s * 3.343, 3.876, t * 3.243], 0.331, 5.135, zinc, 0.331, 8);
  }
  return f.finish();
}

function oreFlow() {
  const f = new Frame();
  for (let j = 0; j < 6; j++) {
    const a = (j * 2 * Math.PI) / 5;
    f.add(
      surface(
        8,
        5,
        (u, v) => {
          const width = j ? 0.148 : 0.663;
          const offset = j ? 0.421 + (1 - v) * 0.741 : 0;
          const r = width * (1.201 - 0.382 * v + 0.122 * Math.sin(6 * Math.PI * u + 7 * v));
          return [
            offset * Math.cos(a) + r * Math.cos(u * Math.PI * 2),
            v,
            offset * Math.sin(a) - r * Math.sin(u * Math.PI * 2),
          ];
        },
        [0.184, 0.071, 0.029, 0.9],
      ),
    );
  }
  return f.finish();
}

export function transfer(yard: Yard, sites: Terminal[]) {
  const arms = sites.flatMap(({ base, west }) =>
    slots.map((x) => ({
      west,
      at: base(x),
      head: { model: transform() },
      dust: { model: transform(), tint: [1, 1, west ? 0.718 : 1] as const },
    })),
  );
  const visible: Instance[] = [];
  yard.add(
    spout(),
    arms.map((a) => a.head),
    { kind: 2252, moving: true, shadow: false, range: 574 },
  );
  yard.add(oreFlow(), visible, { kind: 2253, moving: true, shadow: false, range: 722 });
  return ({ loading, unloading, fill }: ReturnType<typeof run>) => {
    visible.length = 0;
    const flow = 4 * fill * (1 - fill);
    for (const {
      west,
      head,
      dust,
      at: [x, y, z],
    } of arms) {
      const level = west ? loading : unloading;
      const h = 15.612 - 4.159 * level;
      head.model[12] = x;
      head.model[13] = y + h;
      head.model[14] = z;

      if (level < 1 || flow <= 0.01) continue;
      const base = 3.023 + 4.082 * fill;
      const r = Math.sqrt(flow);
      dust.model.set(transform([x, y + base, z], [0, 0, 0], [r, h - base + 0.214, r]));
      visible.push(dust);
    }
  };
}
