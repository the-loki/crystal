import type { MaterialOptions, MeshData } from "@crystal/renderer";
export function recorder(failAt = Infinity) {
  const meshes: MeshData[] = [],
    materials: number[] = [];
  let live = 0;
  const writes: Float32Array[] = [];
  function handle() {
    if (live + 1 === failAt) throw Error("Upload failed");
    live++;
    return {
      destroy() {
        live--;
      },
    };
  }
  return {
    meshes,
    materials,
    writes,
    createDynamicMesh(mesh: MeshData) {
      return {
        ...handle(),
        vertex: {} as GPUBuffer,
        extra: undefined,
        revision: 0,
        write(data: Float32Array) {
          if (data.length !== mesh.vertices.length) throw Error("Dynamic mesh capacity changed");
          writes.push(data.slice());
        },
        invalidate() {},
      };
    },
    live: () => live,
    createMesh(mesh: MeshData) {
      meshes.push(mesh);
      return handle();
    },
    createMaterial({ variant = 0 }: MaterialOptions = {}) {
      materials.push(variant);
      return { ...handle(), masked: false, maskRevision: 0, invalidateMask() {} };
    },
  };
}
