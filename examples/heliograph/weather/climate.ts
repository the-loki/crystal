import type { World } from "@crystal/core";
import type { FogVolume } from "@crystal/fog";
import { type Memory, ResourceScope } from "@crystal/resources";
import { probe, type Vec3, type Volume, Volumes, volume } from "@crystal/volumes";
import { volumeOperations } from "@crystal/volumes/agent";

import { quarryHeight } from "../quarry/terrain.ts";
import { cycle, daylightCycle, reading } from "./cycle.ts";
import { quarryDust } from "./dust.ts";
import { conditions, exposure, front, observe } from "./front.ts";
import { waveWind } from "./sky.ts";

const biomes: Volume[] = [
  {
    shape: { type: "box", center: [11600, 280, 11900], halfExtents: [1880, 450, 2200] },
    blendRadius: 4960,
    params: { sand: 1 },
  },
  {
    shape: { type: "capsule", a: [12700, 1940, -3250], b: [12900, 2290, 100], radius: 1750 },
    blendRadius: 4590,
    params: { rain: 1 },
  },
  {
    shape: { type: "box", center: [2520, 10, 2400], halfExtents: [3000, 130, 1260] },
    blendRadius: 1930,
    params: { salt: 1 },
  },
  {
    shape: { type: "capsule", a: [-6880, 251, 4330], b: [-8400, 250, 7130], radius: 780 },
    blendRadius: 2540,
    params: { mist: 1 },
  },
  {
    shape: { type: "sphere", center: [-8620, 200, -5350], radius: 1740 },
    blendRadius: 2850,
    params: { mineral: 1 },
  },
];
const shoreline: FogVolume[] = [
  {
    shape: { type: "capsule", a: [1440, 20, 1960], b: [5290, 25, 1762], radius: 76 },
    blendRadius: 190,
    density: 0.00041,
    noise: { scale: [730, 158, 380], velocity: [14, 0, 2.7] },
    albedo: [0.8, 0.93, 1],
  },
  {
    shape: { type: "box", center: [-7800, 70, 6060], halfExtents: [330, 120, 2160] },
    blendRadius: 310,
    density: 0.00034,
    noise: { scale: [240, 156, 672], velocity: [4, 0.31, 11] },
    albedo: [0.52, 0.82, 0.94],
  },
  {
    shape: { type: "capsule", a: [-8130, 126, 5380], b: [-6960, 87, 4264], radius: 95 },
    blendRadius: 370,
    density: 0.00056,
    noise: { scale: [360, 120, 477], velocity: [6, 0.44, 13] },
    albedo: [0.48, 0.82, 0.9],
  },
  {
    shape: { type: "capsule", a: [13090, 109, -1250], b: [13010, 2820, -1510], radius: 290 },
    blendRadius: 1050,
    density: 0.00039,
    noise: { scale: [650, 1100, 490], velocity: [27, -16, 4] },
    albedo: [0.63, 0.74, 0.92],
  },
  {
    shape: { type: "box", center: [11920, 133, 13860], halfExtents: [3400, 176, 220] },
    blendRadius: 520,
    density: 0.0006,
    noise: { scale: [1680, 295, 590], velocity: [34, 1.2, 4.4] },
    albedo: [1, 0.615, 0.285],
  },
];

function smooth(x = 0) {
  return x * x * (3 - 2 * x);
}

export function createClimate(world: World, memory: Memory, heightAt = quarryHeight) {
  const banks = [...shoreline, ...quarryDust(heightAt)];
  return ResourceScope.build((scope) => {
    const zones = new Volumes(world, { memory });
    const entity = () => {
      const id = world.create();
      scope.defer(() => world.destroy(id));
      return id;
    };
    scope.defer(() => zones.dispose());
    const observer = entity();
    function follow(position: Vec3) {
      world.set(observer, probe, { position });
    }
    follow([0, 0, 0]);
    for (const region of [...biomes, ...banks]) world.set(entity(), volume, region);
    zones.sync();
    const clock = daylightCycle(world, observer);
    const current = () => world.require(observer, cycle);
    function sample(position: Vec3) {
      const { params } = zones.sample(position, { hdr: true });
      const { hour, weights: w } = current();
      return {
        hour,
        clear: w.clear,
        blanket: w.mist,
        rain: smooth(params.rain) * w.local + w.rain,
        sand: smooth(params.sand) * w.local + w.dust,
        salt: smooth(params.salt) * w.local,
        mist: smooth(params.mist) * w.local + w.mist,
        mineral: smooth(params.mineral) * w.local,
        banks,
      };
    }
    const storm = front(heightAt);
    return {
      zones,
      sample,
      follow,
      front: storm,
      dial: () => reading(current()),
      report(position: Vec3) {
        const { banks, ...region } = sample(position);
        const { time, pending } = world.require(observer, conditions);
        const strike = region.rain > 0 ? storm.at(time) : undefined;
        const strength = strike ? exposure(strike, position, region.rain) : 0;
        return {
          ...region,
          ...reading(current()),
          time,
          wind: waveWind(region, time),
          pending: pending.length,
          volumes: banks.length,
          ...(strike && strength > 0 && { strike: { ...strike, strength } }),
        };
      },
      operations: volumeOperations(zones),
      systems: [clock, ...zones.systems, observe(world, observer, storm, sample)],
    };
  });
}
export type Climate = ReturnType<typeof createClimate>;
export type Region = ReturnType<Climate["sample"]>;
