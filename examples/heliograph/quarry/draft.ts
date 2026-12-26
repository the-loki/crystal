import {
  box,
  type Color,
  cylinder,
  type MeshData,
  type MeshPart,
  merge,
  transform,
  tube,
  type Vec3,
} from "@crystal/geometry";

export const half = Math.PI / 2,
  tau = Math.PI * 2;
export const sides = [-1, 1] as const;
const origin: Vec3 = [0, 0, 0];
const cube = box();

// Industrial meshes use the fourth vertex colour component to select a finish.
// The custom material reconstructs occlusion separately from the encoded finish.
export const ash: Color = [0.042, 0.054, 0.058];
export const black: Color = [0.015, 0.018, 0.018];
export const iron: Color = [0.143, 0.167, 0.174];
export const zinc: Color = [0.435, 0.463, 0.463];
export const rust: Color = [0.303, 0.084, 0.027, 1 / 16];
export const chalk: Color = [0.745, 0.662, 0.497, 1 / 16];
export const ochre: Color = [0.791, 0.313, 0.039, 1 / 16];
export const red: Color = [0.653, 0.078, 0.023, 1 / 16];
export const teal: Color = [0.026, 0.208, 0.22, 1 / 16];
export const warning: Color = [0.961, 0.437, 0.019, 2 / 16];
export const glass: Color = [0.029, 0.093, 0.118, 3 / 16];
export const amber: Color = [1, 0.321, 0.038, 4 / 16];
export const cold: Color = [0.366, 0.862, 1, 4 / 16];
export const beacon: Color = [1, 0.042, 0.012, 5 / 16];
export const pulse: Color = [0.099, 0.773, 1, 6 / 16];

export class Draft {
  private readonly parts: MeshPart[] = [];
  add(
    mesh: MeshData,
    color: Color,
    at: Vec3 = origin,
    rotation: Vec3 = origin,
    scale: number | Vec3 = 1,
  ) {
    this.parts.push({ mesh, model: transform(at, rotation, scale), color });
  }
  block(p: Vec3, size: Vec3, color: Color, rotation: Vec3 = origin) {
    this.add(cube, color, p, rotation, size);
  }
  drum(p: Vec3, r: number, h: number, color: Color, n = 20, rotation: Vec3 = origin) {
    const mesh = cylinder(r, r, h, n);
    // Columns two and three of the procedural atlas wrap around the drum.
    for (let i = 0; i < (n + 1) * 2; i++) mesh.vertices[12 * i + 6] += 2;
    this.add(mesh, color, p, rotation);
  }
  disc(p: Vec3, r: number, h: number, color: Color, n = 24) {
    this.drum(p, r, h, color, n, [half, 0, 0]);
  }
  beam(a: Vec3, b: Vec3, width: number, color: Color, depth = width) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2];
    const l = Math.hypot(x, z);
    this.block(
      [a[0] + x / 2, a[1] + y / 2, a[2] + z / 2],
      [width, depth, Math.hypot(l, y)],
      color,
      [-Math.atan2(y, l), Math.atan2(x, z), 0],
    );
  }
  cable(a: Vec3, b: Vec3, r: number, sag: number, color: Color = ash, steps = 12) {
    const path = Array.from({ length: steps + 1 }, (_, i): Vec3 => {
      const t = i / steps;
      return [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag,
        a[2] + (b[2] - a[2]) * t,
      ];
    });
    this.add(tube(path, r, 5, color, false), [1, 1, 1]);
  }
  mesh() {
    return merge(this.parts);
  }
}

export const concrete: Color = [0.426, 0.368, 0.277, 9 / 16];
export const alloy: Color = [0.692, 0.647, 0.533, 10 / 16];
export const enamel: Color = [0.026, 0.189, 0.213, 10 / 16];
export const ribbon: Color = [0.012, 0.051, 0.067, 11 / 16];
export const solar: Color = [0.019, 0.036, 0.054, 12 / 16];
