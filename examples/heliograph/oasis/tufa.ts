import { surface, transform } from "@crystal/geometry";
import type { Batch, Renderer } from "@crystal/renderer";
import type { ResourceScope } from "@crystal/resources";
import type { Wetland } from "./placement.ts";
import { springs } from "./springs.ts";

const ribs = [
  [1, 0.983, 0.682, 0.819, 0.88, 0.644, 0.51, 0.697, 0.482, 0.429, 0.388],
  [1, 0.91, 0.902, 0.64, 0.73, 0.628, 0.781, 0.631, 0.669, 0.689, 0.53],
  [0.98, 0.94, 0.808, 0.667, 0.84, 0.763, 0.829, 0.651, 0.471, 0.571, 0.243],
  [1, 0.92, 0.817, 0.631, 0.503, 0.556, 0.49, 0.625, 0.649, 0.484, 0.34],
  [1, 0.91, 0.916, 0.771, 0.68, 0.789, 0.774, 0.598, 0.584, 0.57, 0.461],
  [1, 1, 0.931, 0.943, 0.912, 0.903, 0.89, 0.847, 0.821, 0.689, 0.617],
];
const { sin, cos, PI } = Math;

function shape(profile: number, rows: number) {
  const phase = 1.77 * profile + 3.32;
  const strata = ribs[profile];
  return (u: number, v: number): readonly [number, number, number] => {
    const q = (u === 1 ? 0 : u) * PI * 2;
    const capRows = profile === 5 ? 1 : profile < 3 ? 4 : 2;
    const t = Math.max(0, Math.min(1, (v * rows - 1) / (rows - capRows - 1)));
    const cap = Math.max(0, 1 - ((1 - v) * rows) / capRows);
    const k = Math.min(9, Math.floor(t * 10));
    const shoulder = strata[k] + (strata[k + 1] - strata[k]) * (t * 10 - k);
    const crest = sin(4 * q + phase - 0.51 * t);
    const rill = sin(11 * q + 3 * phase - t + crest);
    const arch = sin(5.41 * t + phase - q);
    const flute = 0.143 * crest + 0.093 * sin(7 * q + t + phase) + 0.091 * rill + 0.097 * arch;
    const strataEdge =
      0.061 * sin(24.34 * t + 0.57 * crest + phase) + 0.052 * cos(47.18 * t - 0.7 * rill);
    const grain = 0.052 * sin(17 * q + 18.47 * rill + 73 * t);
    const crust = 0.059 * sin(9 * q + 17 * t + 0.84 * crest);
    const roughness = flute + strataEdge + grain + crust;
    const rim = shoulder * 0.437 * (1 + roughness) * (1 - cap ** 1.54);
    const radius = v === 0 || v === 1 ? 0 : rim;
    const tip = t * t;
    const dx = 0.06 * cos(phase) * tip - 0.063 * sin(4 * t + phase) * t;
    const dz = 0.095 * sin(phase) * tip + 0.032 * cos(4 * t + phase) * t;
    const summit =
      profile === 5
        ? 0.005 + 0.012 * crest + 0.007 * rill
        : 0.073 + 0.047 * sin(q + phase) - 0.034 * crest - 0.029 * rill;
    const y = t * 0.96 + 0.022 - tip * tip * summit * (1 - cap) + 0.013 * cap;
    const breakage = (0.013 * rill + 0.009 * crest + 0.098 * grain) * t * (1 - cap);
    const top = v === 0 ? 0 : v === 1 ? 1 : Math.min(1.022, y + breakage);
    return [radius * cos(q) + dx, top, -radius * sin(q) + dz];
  };
}

export function tufa(profile: number) {
  const n = profile < 3 ? 54 : profile < 5 ? 20 : 11;
  const m = profile < 3 ? 47 : profile < 5 ? 18 : 8;
  const data = surface(n, m, shape(profile, m), (u, v) => {
    const channel = sin(8 * u * PI + 3.32 + 1.77 * profile - 0.51 * v);
    const value = 0.822 + 0.16 * channel + 0.077 * cos(13 * PI * v + 3 * channel);
    return [value, value * 0.971, value * 0.939, 0.54 + 0.46 * Math.min(1, v * 2.7)];
  });
  const a = data.vertices;
  for (let row = 0; row <= m; row++) {
    const left = row * (n + 1) * 12 + 3,
      right = left + n * 12;
    const x = a[left] + a[right],
      y = a[left + 1] + a[right + 1],
      z = a[left + 2] + a[right + 2];
    const len = Math.hypot(x, y, z);
    const normal = [x / len, y / len, z / len];
    a.set(normal, left);
    a.set(normal, right);
  }
  return data;
}

export function chimneys(
  renderer: Pick<Renderer, "createMaterial" | "createMesh">,
  scope: ResourceScope,
  wet: Wetland,
) {
  const piles = springs(wet);
  if (!piles.length) return [];
  const pbr = scope.own(renderer.createMaterial({ variant: 2502 }));
  const rows: Batch[] = [];
  for (let n = 0; n < ribs.length; n++) {
    const group = piles.filter((s) => s.profile === n);
    if (!group.length) continue;
    rows.push({
      pbr,
      mesh: scope.own(renderer.createMesh(tufa(n))),
      surface: "custom",
      castShadow: true,
      revision: 0,
      instances: group.map(({ foot, size, oxide, waterline, yaw }, i) => ({
        model: transform(foot, [0, yaw, 0], size),
        motionId: `oasis/spring/${n}/${i}`,
        roughness: 0.52 + 0.37 * oxide,
        metallic: (waterline - 60) / 16,
      })),
    });
  }
  return rows;
}
