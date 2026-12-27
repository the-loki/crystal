import { multiply, transform } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { ash, black, chalk, Draft, iron, ochre, red, rust, sides, tau, zinc } from "./draft.ts";
import type { Yard } from "./yard.ts";

function tread() {
  const d = new Draft();
  d.block([0, 6.13, 0], [26, 11.99, 15.8], black);
  for (const sign of sides) d.disc([sign * 13, 6.13, 0], 6.13, 16.04, ash, 16);
  d.block([0, 13.54, 0], [28.65, 3.64, 12.26], red);
  d.block([0, 16.24, 0], [17.6, 4.15, 17], iron);
  return d.mesh();
}

function bogie() {
  const d = new Draft();
  d.block([0, 10.56, 8.42], [28.62, 2.05, 1.76], rust);
  d.block([0, 10.94, 9.13], [30.74, 0.67, 0.586], ochre);
  for (let i = -2; i <= 2; i++) {
    const idler = Math.abs(i) === 2;
    const x = 6.48 * i,
      y = idler ? 6.13 : 4.21;
    d.disc([x, y, 8], idler ? 4.85 : 3.07, 1.14, black, 16);
    d.disc([x, y, 8.63], idler ? 4.17 : 2.78, 1.2, iron, 16);
    d.disc([x, y, 9.21], idler ? 3.49 : 2.26, 0.39, ash, 16);
    d.disc([x, y, 9.58], idler ? 1.91 : 1.4, 0.79, idler ? rust : iron, 14);
    d.disc([x, y, 10.03], idler ? 1.44 : 0.86, 0.365, idler ? zinc : ash, 14);
    if (idler) {
      for (let j = 0; j < 8; j++) {
        const a = (tau * j) / 8;
        d.disc([x + Math.cos(a) * 2.88, y + Math.sin(a) * 2.88, 9.51], 0.286, 0.4, zinc, 6);
      }
    } else {
      d.beam([x - 1.23, 8.8, 8.42], [x + 2.9, 7.1, 8.82], 1.15, iron);
      d.disc([x - 1.23, 8.8, 8.93], 0.77, 1.1, ash, 10);
    }
  }
  for (const s of sides) {
    d.block([10.8 * s, 13.61, 6.22], [4.74, 1.18, 1.19], chalk);
    d.block([10.8 * s, 13.61, 6.91], [2.03, 0.895, 0.37], ash);
  }
  return d.mesh();
}

function shoes() {
  const d = new Draft();
  function slat(x: number, y: number, a: number) {
    d.block([x, y, 0], [0.532, 1.82, 17.63], iron, [0, 0, a]);
    d.block([x + 0.29 * Math.cos(a), y + 0.29 * Math.sin(a), 0], [0.173, 0.632, 17.23], ash, [
      0,
      0,
      a,
    ]);
    d.disc([x - 0.111 * Math.cos(a), y - 0.111 * Math.sin(a), 8.77], 0.501, 0.72, ash, 7);
  }
  for (const e of sides) {
    for (let i = -6; i <= 6; i++) slat(i * 2, 6.13 + e * 5.78, e * Math.PI * 0.5);
    for (let i = -4; i <= 4; i++) {
      const a = (i / 18 + 0.25 + 0.25 * e) * Math.PI;
      slat(-13 * e + Math.cos(2 * a) * 5.78, 6.13 + Math.sin(2 * a) * 5.78, 2 * a);
    }
  }
  return d.mesh();
}

export function crawlers(yard: Yard, bodies: readonly Instance[]) {
  const trains: Instance[] = [];
  for (const body of bodies) {
    for (const e of sides)
      for (const x of [-42.5, 0, 42.5]) {
        trains.push({
          model: multiply(body.model, transform([x, 0, 29 * e], [0, e === 1 ? 0 : Math.PI, 0])),
        });
      }
  }
  yard.add(tread(), trains);
  const reverse = trains.map(({ model }) => ({
    model: multiply(model, transform([0, 0, 0], [0, Math.PI, 0])),
  }));
  yard.add(bogie(), [...trains, ...reverse], { range: 1960 });
  yard.add(shoes(), trains, { range: 876 });
}
