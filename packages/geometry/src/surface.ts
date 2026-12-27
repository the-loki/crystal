import { cross, dot, normalize, type Vec3 } from "@crystal/math";
import { Builder, stride, white } from "./builder.ts";
import type { Paint } from "./types.ts";
import { segments } from "./validate.ts";

function tangent(vertices: Float32Array, from: number, to: number): Vec3 {
  const a = from * stride,
    b = to * stride;
  return [
    vertices[b] - vertices[a],
    vertices[b + 1] - vertices[a + 1],
    vertices[b + 2] - vertices[a + 2],
  ];
}

function normals(vertices: Float32Array, columns: number, rows: number) {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const i = y * columns + x;
      const left = x === 0 ? i : i - 1,
        right = x === columns - 1 ? i : i + 1;
      const top = y === 0 ? i : i - columns,
        bottom = y === rows - 1 ? i : i + columns;
      let du = tangent(vertices, left, right);
      let dv = tangent(vertices, top, bottom);
      // At a collapsed edge the adjacent row or column still defines a tangent.
      if (!dot(du, du)) {
        const offset = y ? -columns : columns;
        du = tangent(vertices, left + offset, right + offset);
      }
      if (!dot(dv, dv)) {
        const offset = x ? -1 : 1;
        dv = tangent(vertices, top + offset, bottom + offset);
      }
      vertices.set(normalize(cross(du, dv)), i * stride + 3);
    }
  }
}

export function grid(
  out: Builder,
  width: number,
  height: number,
  emit: (u: number, v: number, row: number) => void,
) {
  for (let row = 0; row <= height; row++) {
    for (let column = 0; column <= width; column++) {
      const corner = out.count;
      emit(column / width, row / height, row);
      if (!row || !column) continue;
      out.triangle(corner - width - 2, corner - width - 1, corner - 1);
      out.triangle(corner - width - 1, corner, corner - 1);
    }
  }
}

export function surface(
  uSteps: number,
  vSteps: number,
  point: (u: number, v: number) => Vec3,
  color: Paint = white,
  normal?: (u: number, v: number, position: Vec3) => Vec3,
) {
  segments(uSteps, 1);
  segments(vSteps, 1);
  const out = new Builder((uSteps + 1) * (vSteps + 1), 2 * uSteps * vSteps, color);
  grid(out, uSteps, vSteps, (u, v) => {
    const p = point(u, v);
    out.vertex(p, normal ? normalize(normal(u, v, p)) : [0, 0, 0], u, v);
  });
  if (!normal) normals(out.vertices, uSteps + 1, vSteps + 1);
  return out.finish();
}
