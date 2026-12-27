import type { Mesh, MeshData, Renderer } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import type { SkinData } from "./skin.ts";

export interface SkinTarget {
  device: GPUDevice;
  memory: Memory;
  createMesh: Renderer["createDynamicMesh"];
}

export interface Deformation {
  mesh: Mesh;
  update(): void;
  destroy(): void;
}

export type SkinBackend = (bind: MeshData, skin: SkinData, target: SkinTarget) => Deformation;

function matrix(m: Float32Array, skin: SkinData, i: number) {
  const {
    joints,
    weights,
    rig: { palette },
  } = skin;
  const a = joints[i] * 16,
    b = joints[i + 1] * 16,
    c = joints[i + 2] * 16,
    d = joints[i + 3] * 16;
  const x = weights[i],
    y = weights[i + 1],
    z = weights[i + 2],
    w = weights[i + 3];
  if (x === 1) {
    for (let k = 0; k < 16; k++) m[k] = palette[a + k];
    return;
  }
  for (let k = 0; k < 16; k++)
    m[k] = palette[a + k] * x + palette[b + k] * y + palette[c + k] * z + palette[d + k] * w;
}

function vector(
  out: Float32Array,
  i: number,
  x: number,
  y: number,
  z: number,
  fallback: Float32Array,
) {
  const norm = Math.sqrt(x * x + y * y + z * z);
  if (norm > 1e-15) {
    out[i] = x / norm;
    out[i + 1] = y / norm;
    out[i + 2] = z / norm;
  } else {
    out[i] = fallback[i];
    out[i + 1] = fallback[i + 1];
    out[i + 2] = fallback[i + 2];
  }
}

function normal(m: Float32Array, src: Float32Array, out: Float32Array, i: number) {
  const x = src[i],
    y = src[i + 1],
    z = src[i + 2];
  const ax = m[5] * m[10] - m[6] * m[9],
    ay = m[6] * m[8] - m[4] * m[10],
    az = m[4] * m[9] - m[5] * m[8];
  const bx = m[9] * m[2] - m[10] * m[1],
    by = m[10] * m[0] - m[8] * m[2],
    bz = m[8] * m[1] - m[9] * m[0];
  const cx = m[1] * m[6] - m[2] * m[5],
    cy = m[2] * m[4] - m[0] * m[6],
    cz = m[0] * m[5] - m[1] * m[4];
  const sign = m[0] * ax + m[1] * ay + m[2] * az < 0 ? -1 : 1;
  vector(
    out,
    i,
    (ax * x + bx * y + cx * z) * sign,
    (ay * x + by * y + cy * z) * sign,
    (az * x + bz * y + cz * z) * sign,
    src,
  );
  return sign;
}

function tangent(m: Float32Array, src: Float32Array, out: Float32Array, i: number, sign: number) {
  const x = src[i],
    y = src[i + 1],
    z = src[i + 2];
  vector(
    out,
    i,
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z,
    src,
  );
  out[i + 3] = src[i + 3] * sign;
}

export function deform(bind: MeshData, skin: SkinData) {
  const { vertices: src, tangents: basis } = bind;
  const vertices = src.slice(),
    tangents = basis?.slice(),
    m = new Float32Array(16);
  function update() {
    for (let i = 0, j = 0; i < src.length; i += 12, j += 4) {
      matrix(m, skin, j);
      const x = src[i],
        y = src[i + 1],
        z = src[i + 2];
      vertices[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      vertices[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      vertices[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      const sign = normal(m, src, vertices, i + 3);
      if (basis && tangents) tangent(m, basis, tangents, j, sign);
    }
  }
  return { vertices, tangents, update };
}

export const cpuSkin: SkinBackend = (bind, skin, target) => {
  const ram = bind.vertices.byteLength + (bind.tangents?.byteLength ?? 0) + 64;
  const lease = target.memory.reserve("GLB CPU skin output", { ram });
  try {
    const output = deform(bind, skin);
    output.update();
    const data = { ...bind, vertices: output.vertices };
    if (output.tangents) data.tangents = output.tangents;
    const mesh = target.createMesh(data);
    return {
      mesh,
      update() {
        output.update();
        mesh.write(output.vertices, output.tangents);
      },
      destroy() {
        lease.release();
        mesh.destroy();
      },
    };
  } catch (error) {
    lease.release();
    throw error;
  }
};
