import type { Collider, HeightAt } from "../flight/terrain.ts";
import { beaconBoxes } from "./beacon.ts";
import { exchangeBoxes } from "./exchange.ts";
import { feedBoxes } from "./feed.ts";
import { headframeBoxes } from "./headframe.ts";
import { direction, railLength, railPoint, railSites } from "./line.ts";
import { markers } from "./signals.ts";
import { archCenter, archDrop, archRadius, piers } from "./supports.ts";
import { terminal, terminalBoxes } from "./terminal.ts";
import { wingBoxes } from "./wing.ts";

function deck(distance: number, end: number, top: number, bottom: number, width: number): Collider {
  const a = railPoint(distance),
    b = railPoint(end);
  return {
    center: [(a[0] + b[0]) * 0.5, (a[1] + b[1] + top + bottom) * 0.5, (a[2] + b[2]) * 0.5],
    size: [
      width,
      top - bottom + Math.abs(b[1] - a[1]),
      Math.hypot(b[0] - a[0], b[2] - a[2]) + 0.86,
    ],
    yaw: direction(a, b)[1],
  };
}

export function railColliders(heightAt: HeightAt): readonly Collider[] {
  const out: Collider[] = [];
  for (let d = 0; d < railLength; d += 32)
    out.push(deck(d, Math.min(railLength, d + 32), 0.68, -8.6, 15.8));
  for (const {
    position: [x, y, z],
    height,
    yaw,
    abutment,
  } of piers(heightAt)) {
    out.push({
      center: [x, y - (height + 7) * 0.5, z],
      size: [17, height - 7, abutment ? 20 : 11.8],
      yaw,
    });
    if (abutment) out.push({ center: [x, y - 81, z], size: [21.84, 17, 20], yaw });
  }
  // Diagonals fill the spaces between each arch rib and the deck.
  for (let d = archCenter - archRadius; d < archCenter + archRadius; d += 16) {
    const a = archDrop(d),
      b = archDrop(d + 16);
    out.push(deck(d, d + 16, -4, -3 - Math.max(a, b), 17));
  }
  const sites = railSites.map((station) => terminal(station, heightAt));
  for (const site of sites) out.push(...terminalBoxes(site));
  out.push(...headframeBoxes(sites[0]), ...feedBoxes(sites[0]));
  out.push(...wingBoxes(sites[1]), ...exchangeBoxes(sites[1]), ...beaconBoxes(sites[1]));
  for (const [x, y, z] of markers(sites))
    out.push({ center: [x, y + 2.31, z], size: [2.36, 4.728, 2.36] });
  for (const s of [0, railLength]) {
    const [x, y, z] = railPoint(s);
    out.push({ center: [x, y + 1.464, z], size: [2.019, 3.061, 9.377] });
  }
  return out;
}
