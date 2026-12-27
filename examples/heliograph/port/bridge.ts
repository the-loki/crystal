import type { Color } from "@crystal/geometry";
import { amber, coal, Frame, iron, ivory, orange, steel } from "../solar/frame.ts";
import { signs } from "./site.ts";

const weathered: Color = [0.184, 0.234, 0.241, 0.9];
const caution: Color = [0.891, 0.377, 0.074, 0.9];
const edge: Color = [0.36, 0.851, 1, 0.5];

function braces(d: Frame, s: number) {
  const x = s * 8.53;
  d.block([x, -3.534, -179.1], [2.245, 0.772, 3.995], weathered, 0.115);
  d.block([x, -3.287, -179.1], [2.457, 0.175, 4.176], orange);
  d.block([x, -4.66, -180.621], [1.435, 1.638, 0.813], iron, 0.078);
  d.beam([x, -4.85, -180.719], [x, -1.342, -185.361], 0.832, 0.541, steel);
  d.beam([x, -4.461, -181.241], [x, -2.101, -184.461], 0.461, 0.649, iron);
  d.block([x, -4.64, -181.084], [1.066, 0.432, 0.249], orange);
  d.block([x, -3.755, -182.186], [1.203, 0.523, 0.757], weathered, 0.056);
  d.block([x, -3.752, -182.564], [1.287, 0.197, 0.183], orange);
  for (const k of signs) {
    d.beam(
      [x, -3.894, -179.1 + k * 1.393],
      [s * 15.489, -1.127, -175 + 6.271 * k],
      0.664,
      0.721,
      weathered,
    );
    d.beam(
      [x, -4.811, -179.29 + k * 1.169],
      [s * 12.05, -1.685, -175.156 + k * 4.326],
      0.261,
      0.55,
      iron,
    );
  }
  d.block([s * 14.071, -1.643, -175], [5.511, 0.256, 14.814], coal);
  d.block([s * 16.765, -0.893, -175], [0.291, 1.464, 14.915], weathered, 0.059);
  d.block([s * 16.927, -0.394, -175], [0.181, 0.184, 14.561], ivory);
  for (let j = 0; j < 8; j++) {
    const z = -181.153 + j * 1.75;
    d.block([s * 16.943, -1.037, z], [0.344, 1.124, 0.245], iron);
    d.block([s * 17.116, -1.01, z], [0.161, 0.43, 0.219], j % 3 === 0 ? amber : orange);
  }
  for (let i = 0; i < 4; i++) {
    const z = -181.679 + i * 4.315;
    d.block([s * 16.216, -0.167, z], [0.768, 0.093, 0.712], iron);
    d.drum([s * 16.216, -0.134, z], 0.277, 0.115, steel, 0.211, 12);
    d.drum([s * 16.216, -0.037, z], 0.16, 0.173, caution, 0.13, 8);
  }
}

function sill(d: Frame) {
  d.block([0, -0.682, -186.181], [22.726, 0.99, 0.713], iron, 0.092);
  d.block([0, -1.139, -185.994], [21.862, 0.308, 1.421], weathered, 0.104);
  d.block([0, -0.874, -186.517], [21.927, 0.093, 0.165], steel);
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 1.796;
    d.block([x, -0.479, -186.516], [1.343, 0.426, 0.278], coal, 0.066);
    d.block(
      [x, -0.453, -186.692],
      [0.891, 0.162, 0.147],
      i === 0 || i === 11 ? amber : edge,
      0.037,
    );
    d.block([x, -0.228, -186.554], [1.413, 0.173, 0.468], i % 2 ? ivory : orange);
    for (const s of signs) d.block([x + s * 0.743, -0.812, -186.413], [0.131, 0.78, 0.29], steel);
  }
}
export function bridge() {
  const d = new Frame();
  for (const s of signs) {
    braces(d, s);
    for (let j = 0; j < 6; j++) {
      const z = -118.5 - j * 12.12;
      const x = s * 11.928;
      d.block([x, -0.828, z], [1.126, 0.453, 11.856], iron);
      d.block([s * 12.487, -0.924, z], [0.359, 0.241, 11.612], steel);
      d.block([s * 12.578, -0.615, z], [0.267, 0.129, 8.82], j % 2 === 0 ? orange : ivory);
      d.beam([x, -0.87, z + 4.727], [s * 9.171, -3.047, z + 1.473], 0.472, 0.44, weathered);
    }
    d.block([s * 14.173, -0.838, -182.296], [5.661, 1.276, 0.521], weathered, 0.082);
    d.block([s * 14.276, -0.816, -182.552], [4.768, 0.516, 0.196], coal);
    for (let j = 0; j < 8; j++)
      d.block([s * (12.466 + j * 0.523), -0.814, -182.671], [0.211, 0.47, 0.163], caution, 0, [
        0,
        0,
        -0.412 * s,
      ]);
  }
  sill(d);
  return d.finish();
}
