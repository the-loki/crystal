import type { Vec3 } from "@crystal/renderer";

export interface RingOptions {
  /** Cells on each side, divisible by four. */
  segments?: number;
  /** Each successive level doubles the preceding spacing. */
  levels?: number;
  spacing?: number;
}

export function ringLayout({ segments = 128, levels = 10, spacing = 1 }: RingOptions) {
  if (!Number.isInteger(segments) || segments < 16 || segments > 256 || segments % 4)
    throw RangeError("Expected 16 to 256 cells per side in multiples of four");
  if (!Number.isInteger(levels) || levels < 1 || levels > 16)
    throw RangeError("Expected 1 to 16 clipmap levels");
  const step = Math.fround(spacing);
  const span = segments * step * 2 ** (levels - 1);
  if (!(step >= 2 ** -30) || !(span <= 2 ** 40)) throw RangeError("Invalid clipmap spacing");
  const steps = Array.from({ length: levels }, (_, i) => step * 2 ** i);
  const vertices = (segments + 1) ** 2;
  const triangles = segments ** 2 * (2 + (levels - 1) * 1.5);
  return { segments, steps, vertices, triangles, span };
}

export function ringOrigin([x, , z]: Vec3, step: number) {
  const i = Math.floor(Math.fround(x) / step),
    j = Math.floor(Math.fround(z) / step);
  if (!(Math.max(Math.abs(i), Math.abs(j)) < 2 ** 22))
    throw RangeError("Move the clipmap closer to the local origin");
  return [i * step, j * step] as const;
}

export function gridIndices(n: number, solid: boolean) {
  const q = n / 4;
  const ids = new Uint32Array((n * n - (solid ? 0 : 4 * q * q)) * 6);
  let at = 0;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      if (!solid && x >= q && x < n - q && z >= q && z < n - q) continue;
      const a = z * (n + 1) + x,
        b = a + n + 1;
      ids[at++] = a;
      ids[at++] = b;
      ids[at++] = a + 1;
      ids[at++] = a + 1;
      ids[at++] = b;
      ids[at++] = b + 1;
    }
  }
  return ids;
}
