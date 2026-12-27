import type { Cluster, StreamOptions } from "./types.ts";

// The maximum absolute row sum of A^T A bounds squared stretch, including shear.
function stretch(m: Float32Array) {
  let upper = 0;
  for (let i = 0; i < 12; i += 4) {
    let row = 0;
    for (let j = 0; j < 12; j += 4)
      row += Math.abs(m[i] * m[j] + m[i + 1] * m[j + 1] + m[i + 2] * m[j + 2]);
    upper = Math.max(upper, row);
  }
  return Math.sqrt(upper);
}

function transform(page: Cluster, m: Float32Array, scale: number): Cluster {
  const min: [number, number, number] = [m[12], m[13], m[14]],
    max: [number, number, number] = [...min];
  for (let i = 0; i < 3; i++)
    for (let k = 0; k < 3; k++) {
      const a = m[i + 4 * k] * page.min[k],
        b = m[i + 4 * k] * page.max[k];
      min[i] += Math.min(a, b);
      max[i] += Math.max(a, b);
    }
  return {
    id: page.id,
    depth: page.depth,
    bytes: page.bytes,
    min,
    max,
    error: page.error * scale,
    children: () => page.children(),
  };
}

export function placement(instance: StreamOptions["instance"]) {
  const model = instance
    ? new Float32Array(instance.model)
    : new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  if (
    model.length !== 16 ||
    !model.every(Number.isFinite) ||
    model[3] ||
    model[7] ||
    model[11] ||
    model[15] !== 1
  )
    throw RangeError("Expected a static affine geometry transform");
  const scale = stretch(model);
  if (!scale) throw RangeError("Invalid geometry scale");
  return {
    instances: [{ ...instance, model }],
    world: (page: Cluster) => (instance ? transform(page, model, scale) : page),
  };
}
