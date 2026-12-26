import { transform, type Vec3 } from "@crystal/geometry";
import type { Batch, DynamicMesh, Instance, Renderer } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";

const capacity = 2688,
  stride = 48;
const bytes = capacity * stride * 4;
function triangles() {
  const data = new Uint32Array(capacity * 6);
  for (let i = 0; i < capacity; i++) {
    const j = i * 4;
    data.set([j, j + 1, j + 2, j + 1, j + 3, j + 2], 6 * i);
  }
  return data;
}
export type Factory = Pick<Renderer, "createDynamicMesh" | "createMaterial">;

export class Sheet {
  stats = {
    quads: 0,
    capacity,
    bytes,
    uploaded: 0,
    discarded: 0,
    streaks: 0,
    ripples: 0,
    splashes: 0,
    mist: 0,
    flies: 0,
    bolts: 0,
  };
  batches: Batch[] = [];
  eye: Vec3 = [0, 0, 0];
  vx = 0;
  vy = 0;
  vz = 1;
  rx = 1;
  rz = 0;
  private vertices: Float32Array<ArrayBuffer>;
  private mesh: DynamicMesh;
  private identity: Instance = { model: transform() };
  private instances: Instance[] = [];
  private last = 0;
  private release: () => void;
  constructor(renderer: Factory, memory?: Memory) {
    const pbr = renderer.createMaterial({ variant: 800 });
    try {
      const ticket = memory?.reserve("Rain vertices", { ram: bytes });
      this.release = () => ticket?.release();
      try {
        this.vertices = new Float32Array(capacity * stride);
        this.mesh = renderer.createDynamicMesh({ vertices: this.vertices, indices: triangles() });
        this.batches.push({
          mesh: this.mesh,
          pbr,
          surface: "custom",
          castShadow: false,
          transparent: true,
          instances: this.instances,
        });
      } catch (error) {
        this.release();
        throw error;
      }
    } catch (error) {
      pbr.destroy();
      throw error;
    }
  }
  begin(eye: Vec3, target: Vec3) {
    this.eye = eye;
    const x = target[0] - eye[0],
      y = target[1] - eye[1],
      z = target[2] - eye[2];
    const len = Math.hypot(x, y, z),
      side = Math.hypot(x, z);
    this.vx = len ? x / len : 0;
    this.vy = len ? y / len : 0;
    this.vz = len ? z / len : 1;
    this.rx = side ? z / side : 1;
    this.rz = side ? -x / side : 0;
    const s = this.stats;
    s.streaks = s.ripples = s.splashes = s.mist = s.flies = s.bolts = 0;
    s.quads = s.uploaded = s.discarded = 0;
  }
  // R and U span one half of the quad on each axis.
  quad(
    kind: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    ux: number,
    uy: number,
    uz: number,
    strength: number,
    phase = 0,
    seed = 0,
  ) {
    if (strength < 0.001) return;
    const { stats, vertices: v } = this;
    if (stats.quads === capacity) {
      stats.discarded++;
      return;
    }
    let j = stats.quads++ * stride;
    for (let i = 0; i < 4; i++) {
      const a = i & 1 ? 1 : -1,
        b = i & 2 ? 1 : -1;
      v[j] = x + a * rx + b * ux;
      v[j + 1] = y + a * ry + b * uy;
      v[j + 2] = z + a * rz + b * uz;
      v[j + 4] = 1;
      v[j + 6] = a;
      v[j + 7] = b;
      v[j + 8] = strength;
      v[j + 9] = phase;
      v[j + 10] = seed;
      v[j + 11] = kind * 0.1;
      j += 12;
    }
  }
  finish() {
    const { stats } = this;
    if (!stats.quads) {
      this.instances.length = 0;
      return;
    }
    if (stats.quads < this.last) this.vertices.fill(0, stats.quads * stride, this.last * stride);
    this.last = stats.quads;
    this.mesh.write(this.vertices);
    this.instances[0] = this.identity;
    stats.uploaded = bytes;
  }
  destroy() {
    this.release();
    this.mesh.destroy();
    this.batches[0].pbr?.destroy();
    this.instances.length = this.batches.length = 0;
    this.vertices = new Float32Array();
    this.stats.quads = this.stats.uploaded = 0;
  }
}
