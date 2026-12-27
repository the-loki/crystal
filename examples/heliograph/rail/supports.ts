import type { HeightAt } from "../flight/terrain.ts";
import { railFrame, railLength } from "./line.ts";

export const archCenter = 2048,
  archRadius = 160;
export function archDrop(distance: number) {
  return 18 + 60 * ((distance - archCenter) / archRadius) ** 2;
}

export function piers(heightAt: HeightAt) {
  const items = [];
  for (let distance = 48; distance < railLength; distance += 80) {
    if (Math.abs(distance - archCenter) < archRadius) continue;
    const { position, rotation } = railFrame(distance);
    const [x, y, z] = position;
    let base = heightAt(x, z);
    for (const dx of [-10, 10])
      for (const dz of [-10, 10]) base = Math.min(base, heightAt(x + dx, z + dz));
    if (!Number.isFinite(base)) throw RangeError("Invalid pier foundation");
    const abutment = Math.abs(distance - archCenter) === archRadius;
    items.push({
      position,
      yaw: rotation[1],
      distance,
      abutment,
      height: Math.max(16, y - base + 3),
    });
  }
  return items;
}
