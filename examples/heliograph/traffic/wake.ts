import { surface, transform } from "@crystal/geometry";
import { courierAt, type lanes } from "./flights.ts";
import { frost, type Landing, sides, tau } from "./routes.ts";

export function wake(yard: Landing) {
  const tube = surface(
    10,
    1,
    (u, v) => [1.57 * Math.cos(tau * u), 1.57 * Math.sin(tau * u), v],
    frost,
  );
  const row = yard.add(tube, [], 2014, 4230);
  row.transparent = true;
  row.castShadow = false;
  return row;
}
export function vapour() {
  return Array.from({ length: 6 }, (_, i) => ({ model: transform(), parameter: i >> 1 }));
}

function nozzle(model: Float32Array, axis: number, side: number) {
  return (
    model[12 + axis] + 10.54 * side * model[axis] - 0.57 * model[4 + axis] - 13.81 * model[8 + axis]
  );
}

// Reconstruct short segments from the timetable, even after a seek or a camera cut.
export function trace(
  trails: ReturnType<typeof vapour>,
  lane: (typeof lanes)[number],
  time: number,
  wing: number,
  head: Float32Array,
) {
  let a = head;
  for (let i = 0; i < 3; i++) {
    const { position, rotation } = courierAt(lane, time - 0.62 * (i + 1), wing);
    const b = transform(position, rotation);
    for (let d = 0; d < 2; d++) {
      const m = trails[2 * i + d].model;
      for (let j = 0; j < 3; j++) {
        const start = nozzle(a, j, sides[d]);
        m[j] = -a[j];
        m[4 + j] = a[4 + j];
        m[8 + j] = nozzle(b, j, sides[d]) - start;
        m[12 + j] = start;
      }
    }
    a = b;
  }
}
