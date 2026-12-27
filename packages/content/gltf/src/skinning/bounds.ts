import type { Vec3 } from "@crystal/math";
import type { SkinData } from "../decode/skin.ts";

// Every convex combination is inside the union's enclosing box.
export function jointBounds(vertices: Float32Array, { rig, joints, weights }: SkinData) {
  const bounds = new Float32Array(rig.joints.length * 6);
  for (let j = 0; j < bounds.length; j += 6) {
    bounds.fill(Infinity, j, j + 3);
    bounds.fill(-Infinity, j + 3, j + 6);
  }
  for (let i = 0, k = 0; i < vertices.length; i += 12, k += 4) {
    for (let n = k; n < k + 4; n++) {
      if (!weights[n]) continue;
      const b = joints[n] * 6;
      for (let r = 0; r < 3; r++) {
        bounds[b + r] = Math.min(bounds[b + r], vertices[i + r]);
        bounds[b + r + 3] = Math.max(bounds[b + r + 3], vertices[i + r]);
      }
    }
  }
  return bounds;
}

export function poseBounds(bounds: Float32Array, palette: Float32Array): [Vec3, Vec3] {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0, m = 0; i < bounds.length; i += 6, m += 16) {
    if (bounds[i] === Infinity) continue;
    for (let r = 0; r < 3; r++) {
      let lo = palette[m + 12 + r],
        hi = lo,
        scale = Math.abs(lo);
      for (let c = 0; c < 3; c++) {
        const k = palette[m + c * 4 + r];
        const a = k * bounds[i + c],
          b = k * bounds[i + c + 3];
        lo += Math.min(a, b);
        hi += Math.max(a, b);
        scale += Math.max(Math.abs(a), Math.abs(b));
      }
      const pad = (1 + scale) * 0.000002;
      min[r] = Math.min(min[r], lo - pad);
      max[r] = Math.max(max[r], hi + pad);
    }
  }
  return [min, max];
}
