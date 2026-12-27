export const flats = [
  { name: "south", x: 6024, z: 11856, level: 69, angle: -1.13, radius: 83, count: 31 },
  { name: "headland", x: 6112, z: 10904, level: 68, angle: 1.92, radius: 98, count: 26 },
  { name: "rose", x: 8240, z: 11464, level: 65, angle: 1.66, radius: 102, count: 33 },
  { name: "mirror", x: 7752, z: 10328, level: 68, angle: -1, radius: 94, count: 26 },
  { name: "west", x: 4776, z: 11272, level: 68, angle: 1.51, radius: 95, count: 19 },
  { name: "amber", x: 5168, z: 10664, level: 74, angle: 2.2, radius: 92, count: 21 },
] as const;
export type Flat = (typeof flats)[number];

export function refuge(x: number, z: number, level: number) {
  return flats.some((f) => level === f.level && (f.x - x) ** 2 + (f.z - z) ** 2 < 56 ** 2);
}
