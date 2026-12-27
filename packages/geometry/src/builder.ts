import { assertFloat32Values, type Vec3 } from "@crystal/math";
import type { Color, MeshData, Paint } from "./types.ts";

export const stride = 12;
export const white: Color = [1, 1, 1];

export function checkColor(color: Color) {
  assertFloat32Values(color, color.length === 3 ? 3 : 4, "color");
  const [r, g, b, ao = 1] = color;
  if (Math.min(r, g, b, ao) < 0 || ao > 1)
    throw new RangeError("Invalid color or ambient occlusion");
}

export class Builder {
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
  readonly paint: Paint;
  count = 0;
  used = 0;

  constructor(vertexCount: number, triangleCount: number, paint: Paint) {
    if (vertexCount * stride > 0xffffffff || triangleCount * 3 > 0xffffffff)
      throw new RangeError("Mesh too large");
    if (typeof paint !== "function") checkColor(paint);
    this.paint = paint;
    this.vertices = new Float32Array(vertexCount * stride);
    this.indices = new Uint32Array(triangleCount * 3);
  }

  vertex(p: Vec3, n: Vec3, u: number, v: number) {
    assertFloat32Values(p, 3, "position");
    let color = this.paint;
    if (typeof color === "function") {
      color = color(u, v, p);
      checkColor(color);
    }
    const offset = this.count++ * stride;
    this.vertices.set(p, offset);
    this.vertices.set(n, offset + 3);
    this.vertices[offset + 6] = u;
    this.vertices[offset + 7] = v;
    this.vertices.set(color, offset + 8);
    this.vertices[offset + 11] = color[3] ?? 1;
  }

  triangle(a: number, b: number, c: number) {
    if (collinear(this.vertices, a * stride, b * stride, c * stride)) return;
    this.indices[this.used++] = a;
    this.indices[this.used++] = b;
    this.indices[this.used++] = c;
  }

  finish(): MeshData {
    if (!this.used) throw new RangeError("Mesh contains no nondegenerate triangles");
    return { vertices: this.vertices, indices: this.indices.subarray(0, this.used) };
  }
}

// At an axis or pole a grid cell becomes a single triangle.
function collinear(p: Float32Array, a: number, b: number, c: number) {
  const x = p[b] - p[a],
    y = p[b + 1] - p[a + 1],
    z = p[b + 2] - p[a + 2];
  const u = p[c] - p[a],
    v = p[c + 1] - p[a + 1],
    w = p[c + 2] - p[a + 2];
  return x * v === y * u && x * w === z * u && y * w === z * v;
}
