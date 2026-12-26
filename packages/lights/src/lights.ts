import type { Vec3 } from "@crystal/renderer";

interface Lamp {
  position: Vec3;
  color: Vec3;
  intensity: number;
  radius: number;
}

export interface PointLight extends Lamp {
  type: "point";
}

export interface SpotLight extends Lamp {
  type: "spot";
  direction: Vec3;
  innerAngle: number;
  outerAngle: number;
}

export type Light = PointLight | SpotLight;

export interface LightOptions {
  maxLights?: number;
  maxPerTile?: number;
  tileSize?: number;
}

export function limits({ maxLights = 4096, maxPerTile = 64, tileSize = 16 }: LightOptions) {
  if (!Number.isSafeInteger(maxLights) || maxLights < 1 || maxLights > 0xfffffff)
    throw RangeError("Invalid maxLights");
  if (!Number.isSafeInteger(maxPerTile) || maxPerTile < 1 || maxPerTile > 0xfffffff)
    throw RangeError("Invalid maxPerTile");
  if (![8, 16, 32].includes(tileSize)) throw RangeError("Invalid tileSize");
  return { maxLights, maxPerTile, tileSize };
}

function finite(value: number) {
  return Number.isFinite(value) && Number.isFinite(Math.fround(value));
}
function vector(value: Vec3) {
  return value.length === 3 && finite(value[0]) && finite(value[1]) && finite(value[2]);
}

export function copy(item: Light): Light {
  if (!item) throw TypeError("Missing light descriptor");
  const { position, color, intensity, radius } = item;
  if (!vector(position)) throw RangeError("Invalid light position");
  if (!finite(intensity) || intensity < 0) throw RangeError("Invalid light intensity");
  if (!vector(color) || color.some((n) => n < 0 || !finite(n * intensity)))
    throw RangeError("Invalid light color");
  if (
    !finite(radius) ||
    radius <= 0 ||
    !finite(radius * radius) ||
    Math.fround(radius * radius) === 0
  )
    throw RangeError("Invalid light radius");
  const base: Lamp = { position: [...position], color: [...color], intensity, radius };
  if (item.type === "point") return { ...base, type: "point" };
  if (item.type !== "spot") throw Error("Unknown light type");
  const { direction, innerAngle, outerAngle } = item;
  if (!vector(direction) || !Math.hypot(...direction)) throw RangeError("Invalid spot direction");
  if (
    !finite(innerAngle) ||
    !finite(outerAngle) ||
    !(innerAngle >= 0 && innerAngle < outerAngle && outerAngle <= Math.PI / 2)
  )
    throw RangeError("Invalid spot cone angles");
  return { ...base, type: "spot", direction: [...direction], innerAngle, outerAngle };
}
