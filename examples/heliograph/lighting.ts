import type { Vec3 } from "@crystal/renderer";
import type { Region } from "@crystal/scenery/lighting";
import { portSite } from "./port/site.ts";
import { itinerary, type Station } from "./survey/route.ts";

type Patch = Region["patches"][number];
export const grid: Vec3 = [12, 9, 12];

function floor(
  [x, y, z]: Vec3,
  w: number,
  d: number,
  albedo: Vec3,
  irradiance: Vec3,
  up = 1,
): Patch {
  return {
    origin: [x - w / 2, y, z - d / 2],
    u: [w, 0, 0],
    v: [0, 0, d],
    normal: [0, up, 0],
    albedo,
    irradiance,
  };
}

function wall(
  [x, y, z]: Vec3,
  d: number,
  h: number,
  side: number,
  albedo: Vec3,
  irradiance: Vec3,
): Patch {
  return {
    origin: [x, y, z - d / 2],
    u: [0, 0, d],
    v: [0, h, 0],
    normal: [side, 0, 0],
    albedo,
    irradiance,
  };
}

function room(
  id: string,
  [x, y, z]: Vec3,
  [w, h, d]: Vec3,
  patches: Patch[],
  fade: number,
): Region {
  return {
    id,
    min: [x - w, y - h, z - d],
    max: [x + w, y + h, z + d],
    patches,
    fade,
    integration: "projected",
  };
}
function terminal(): Region[] {
  const [x, y, z] = portSite;
  const service = z + 54;
  const concrete: Vec3 = [0.67, 0.56, 0.43];
  const shade: Vec3 = [0.74, 0.88, 1.08];
  return [
    room(
      "apron",
      [x, y + 8, z],
      [47, 18, 39],
      [
        floor([x, y - 0.12, z], 53, 50, concrete, [2.3, 1.87, 1.78]),
        wall([x - 32, y, z + 3], 19, 7, 1, [0.78, 0.39, 0.13], [2.4, 1.64, 1.3]),
        wall([x + 32, y, z], 42, 11, -1, [0.4, 0.51, 0.66], [1.6, 1.64, 1.92]),
      ],
      9,
    ),
    room(
      "hangar",
      [x, y + 8, service],
      [29, 14, 33],
      [
        floor([x, y - 0.2, service], 40, 49, concrete, [1.68, 1.4, 1.27]),
        floor([x, y + 18.7, service], 39, 48, [0.48, 0.74, 0.86], shade, -1),
        wall([x - 21, y, service], 47, 16, 1, [0.56, 0.34, 0.21], [2.22, 1.53, 1.26]),
        wall([x + 21, y, service], 47, 16, -1, [0.25, 0.54, 0.67], [1.17, 1.4, 1.51]),
      ],
      5,
    ),
  ];
}

const decks: Record<Station["key"], { level: number; radius: number; color: Vec3 }> = {
  lagoon: { level: 5.3, radius: 29, color: [0.53, 0.67, 0.78] },
  ridge: { level: 1917.82, radius: 28, color: [0.44, 0.54, 0.69] },
  gorge: { level: 501.81, radius: 47, color: [0.44, 0.54, 0.6] },
  erg: { level: 131.82, radius: 67, color: [0.77, 0.52, 0.31] },
  quarry: { level: 64.9, radius: 85, color: [0.68, 0.4, 0.27] },
  solar: { level: 251.8, radius: 26, color: [0.32, 0.39, 0.41] },
};
function instrument({ target: [x, , z], key }: Station): Region {
  const { level: y, radius: r, color } = decks[key];
  const panels = [floor([x, y, z], 2 * r, r * 2, color, [1.27, 1.2, 1.13])];
  if (key === "ridge")
    panels.push(wall([x + 28, y, z - 8], 36, 15, -1, [0.82, 0.39, 0.13], [1.1, 0.89, 0.82]));
  if (key === "lagoon")
    panels.push(floor([x, 0, z], 180, 180, [0.13, 0.48, 0.53], [0.53, 0.7, 1.13]));
  if (key === "quarry")
    panels.push(wall([x + 88, y, z], 214, 120, -1, [0.48, 0.29, 0.17], [1.4, 1.01, 0.88]));
  return room(key, [x, y + r * 0.45, z], [r * 1.62, r * 0.95, r * 1.62], panels, r * 0.35);
}

// Broad reflected fill from the water and the upper sandstone walls under the bridge.
function river() {
  const x = -7786,
    z = 6392;
  return room(
    "river",
    [x, 245, z],
    [497, 386, 981],
    [
      floor([x, 0, z], 248, 1460, [0.14, 0.52, 0.62], [0.88, 1.32, 1.65]),
      wall([x - 363, 38, z], 1740, 490, 1, [0.73, 0.42, 0.29], [1.12, 0.93, 0.88]),
      wall([x + 358, 94, z], 1630, 510, -1, [0.69, 0.39, 0.27], [1.74, 1.51, 1.36]),
    ],
    119,
  );
}
export function indirect() {
  return [...terminal().reverse(), ...itinerary.map(instrument), river()];
}
