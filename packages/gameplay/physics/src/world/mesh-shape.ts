import type Jolt from "jolt-physics";
import type { MeshShape } from "../types.ts";

function populate(
  J: typeof Jolt,
  settings: Jolt.MeshShapeSettings,
  { positions, indices }: MeshShape,
) {
  const vertices = settings.mTriangleVertices,
    triangles = settings.mIndexedTriangles;
  vertices.resize(positions.length / 3);
  triangles.reserve(indices.length / 3);
  const first = J.getPointer(vertices.at(0)),
    next = J.getPointer(vertices.at(1));
  if (next - first !== 12) throw Error("Unexpected Jolt vertex layout");
  J.HEAPF32.set(positions, first / 4);
  const face = new J.IndexedTriangle();
  try {
    face.mMaterialIndex = 0;
    face.mUserData = 0;
    for (let i = 0; i < indices.length; i += 3) {
      face.set_mIdx(0, indices[i]);
      face.set_mIdx(1, indices[i + 1]);
      face.set_mIdx(2, indices[i + 2]);
      triangles.push_back(face);
    }
  } finally {
    J.destroy(face);
  }
  settings.Sanitize();
}

export function createMeshShape(J: typeof Jolt, mesh: MeshShape) {
  const available = J.JoltInterface.prototype.sGetFreeMemory();
  const cost = mesh.positions.byteLength * 4 + mesh.indices.byteLength * 20;
  if (available < cost + 8 * 1024 * 1024)
    throw RangeError("Insufficient Jolt heap for triangle acceleration data");
  const settings = new J.MeshShapeSettings();
  try {
    populate(J, settings, mesh);
    const result = settings.Create();
    try {
      if (!result.IsValid()) throw RangeError("Jolt rejected triangle mesh");
      const shape = result.Get();
      shape.AddRef();
      return shape;
    } finally {
      result.Clear();
    }
  } finally {
    J.destroy(settings);
  }
}
