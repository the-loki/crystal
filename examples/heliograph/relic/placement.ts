import type { Vec3 } from "@crystal/geometry";

export const yaw = 0.249;
const c = Math.cos(yaw),
  s = Math.sin(yaw);
const originX = -2944,
  originZ = 4928;

// The river leaves the canyon toward +u. Positive v is the right bank downstream.
export function world(u: number, y: number, v: number): Vec3 {
  return [originX + c * u + s * v, y, originZ + c * v - s * u];
}

// Rectangles in metres enclose structural footprints, leaving the opposite
// shore and the approaches to the lift free to grow. Test the whole rock.
const footprints = [
  [894, 1510, 154, 356], // drydock and both halves of the carrier
  [625, 846, 115, 685], // inlet and turbine hall
  [-946, -824, -685, -192], // siphon supports
  [-962, -805, 96, 391],
  [-176, 296, -336, 340], // headgate and submerged lock
  [337, 584, 200, 457], // breached shaft
  [90, 505, 446, 877], // pressure transfer and cooling shelf
  [-910, -177, -402, -184], // rear terraces
  [-302, 1509, -844, -174], // worker ward
  [485, 1003, -178, -156], // hillside market
] as const;

export function allowsDebris(x: number, z: number, r: number) {
  const dx = x - originX,
    dz = z - originZ;
  if (Math.abs(dx) > 1830 + r || Math.abs(dz) > 1270 + r) return true;
  const u = c * dx - s * dz,
    v = s * dx + c * dz;
  for (const [left, right, near, far] of footprints) {
    const a = Math.max(0, left - u, u - right);
    const b = Math.max(0, near - v, v - far);
    if (a * a + b * b <= r * r) return false;
  }
  return true;
}
