import type { Batch, MaterialOptions, Mesh, MeshData, Vec3 } from "@crystal/renderer";

export function recorder(failOn = Infinity) {
  const meshes = new Map<Mesh, MeshData>();
  const variants: number[] = [];
  let live = 0;
  function resource() {
    if (live + 1 === failOn) throw Error("Upload interrupted");
    live++;
    return {
      destroy() {
        live--;
      },
    };
  }
  return {
    meshes,
    variants,
    live: () => live,
    createMesh(data: MeshData) {
      const mesh = resource();
      meshes.set(mesh, data);
      return mesh;
    },
    createMaterial({ variant = 0 }: MaterialOptions = {}) {
      variants.push(variant);
      return { ...resource(), masked: false, maskRevision: 0, invalidateMask() {} };
    },
  };
}

export function points(
  batches: readonly Batch[],
  meshes: Map<Mesh, MeshData>,
  origin: Vec3,
  visit: (x: number, y: number, z: number) => void,
) {
  for (const { mesh, instances } of batches) {
    const data = meshes.get(mesh);
    if (!data) throw Error("Renderer received an unknown mesh");
    const v = data.vertices;
    for (const { model: m } of instances) {
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = [v[i], v[i + 1], v[i + 2]];
        visit(
          m[0] * x + m[4] * y + m[8] * z + m[12] - origin[0],
          m[1] * x + m[5] * y + m[9] * z + m[13] - origin[1],
          m[2] * x + m[6] * y + m[10] * z + m[14] - origin[2],
        );
      }
    }
  }
}
