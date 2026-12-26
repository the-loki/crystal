import type { Optional } from "@crystal/core";
import { transform, type Vec3 } from "@crystal/geometry";
import type { Batch, DynamicMesh, Instance, Material, Renderer } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";
import { cross, lateral, plus, tau, unit } from "./light.ts";

export type Factory = Pick<Renderer, "createDynamicMesh" | "createMaterial">;
const sizes = [128, 512, 2048];
const stride = 48;
const capacity = sizes.reduce((a, b) => a + b, 0);
const bytes = capacity * stride * Float32Array.BYTES_PER_ELEMENT;
interface Page {
  mesh: DynamicMesh;
  vertices: Float32Array<ArrayBuffer>;
  instances: Instance[];
  last: number;
}
function topology(size: number) {
  const indices = new Uint32Array(size * 6);
  for (let i = 0; i < size; i++) {
    const a = i * 4;
    indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6);
  }
  return indices;
}
function vertex(
  dst: Float32Array,
  i: number,
  p: Vec3,
  u: number,
  v: number,
  c: Vec3,
  glow: number,
) {
  dst[i] = p[0];
  dst[i + 1] = p[1];
  dst[i + 2] = p[2];
  dst[i + 4] = 1;
  dst[i + 6] = u;
  dst[i + 7] = v;
  dst[i + 8] = c[0];
  dst[i + 9] = c[1];
  dst[i + 10] = c[2];
  dst[i + 11] = glow;
}

// Each page is uploaded only while active. The shader reads the effect code from the integer UV band.
export class GlowMesh {
  readonly batches: Batch[] = [];
  readonly stats = {
    quads: 0,
    capacity,
    discarded: 0,
    omitted: 0,
    bytes,
    uploaded: 0,
    impacts: 0,
    rejected: 0,
  };
  private pages: Page[] = [];
  private ticket: Optional<Reservation>;
  private material: Material;
  private index = 0;
  private cursor = 0;
  private identity: Instance = { model: transform() };
  eye: Vec3 = [0, 0, 0];
  constructor(renderer: Factory, memory?: Memory) {
    this.material = renderer.createMaterial({ variant: 650 });
    try {
      this.ticket = memory?.reserve("Combat effect vertices", { ram: bytes });
      for (const size of sizes) {
        const vertices = new Float32Array(stride * size);
        const mesh = renderer.createDynamicMesh({ vertices, indices: topology(size) });
        const instances: Instance[] = [];
        this.pages.push({ mesh, vertices, instances, last: 0 });
        this.batches.push({
          mesh,
          instances,
          pbr: this.material,
          surface: "custom",
          transparent: true,
          castShadow: false,
        });
      }
    } catch (error) {
      this.destroy();
      throw error;
    }
  }
  begin(eye: Vec3) {
    this.eye = eye;
    this.index = this.cursor = 0;
    this.stats.quads = this.stats.discarded = this.stats.omitted = this.stats.uploaded = 0;
  }
  quad(
    style: number,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d: Vec3,
    color: Vec3,
    gain: number,
    end = gain,
    u = 0,
    w = 1,
  ) {
    if (gain <= 0 && end <= 0) return;
    if (this.stats.quads >= capacity) {
      this.stats.discarded++;
      return;
    }
    if (this.cursor === this.pages[this.index].vertices.length) {
      this.index++;
      this.cursor = 0;
    }
    const dst = this.pages[this.index].vertices;
    const i = this.cursor,
      band = style * 4;
    vertex(dst, i, a, band + u, -1, color, gain);
    vertex(dst, i + 12, b, band + u, 1, color, gain);
    vertex(dst, i + 24, c, band + w, -1, color, end);
    vertex(dst, i + 36, d, band + w, 1, color, end);
    this.cursor += stride;
    this.stats.quads++;
  }
  stroke(a: Vec3, b: Vec3, r: number, color: Vec3, gain: number, end = gain, tail = r, style = 0) {
    const view = unit(plus(this.eye, a, -1));
    const side = cross(view, plus(b, a, -1));
    const n = Math.hypot(...side) > 1e-6 ? unit(side) : lateral(view);
    this.quad(
      style,
      plus(a, n, -r),
      plus(a, n, r),
      plus(b, n, -tail),
      plus(b, n, tail),
      color,
      gain,
      end,
    );
  }
  sprite(p: Vec3, r: number, color: Vec3, gain: number, style = 1, height = r) {
    const view = unit(plus(this.eye, p, -1));
    const x = lateral(view),
      y = cross(view, x);
    const a = plus(p, x, -r),
      b = plus(p, x, r);
    this.quad(
      style,
      plus(a, y, -height),
      plus(a, y, height),
      plus(b, y, -height),
      plus(b, y, height),
      color,
      gain,
    );
  }
  ring(p: Vec3, axis: Vec3, r: number, width: number, color: Vec3, gain: number, n = 36) {
    if (gain <= 0) return;
    const x = lateral(axis),
      y = cross(axis, x);
    let a = plus(p, x, r - width),
      b = plus(p, x, r + width);
    for (let i = 1; i <= n; i++) {
      const angle = (i * tau) / n;
      const normal = plus(plus([0, 0, 0], x, Math.cos(angle)), y, Math.sin(angle));
      const c = plus(p, normal, r - width),
        d = plus(p, normal, r + width);
      this.quad(0, a, b, c, d, color, gain);
      a = c;
      b = d;
    }
  }
  finish() {
    for (const [i, page] of this.pages.entries()) {
      const { vertices, instances } = page;
      const count = i < this.index ? vertices.length : i === this.index ? this.cursor : 0;
      if (!count) {
        instances.length = 0;
        continue;
      }
      if (count < page.last) vertices.fill(0, count, page.last);
      page.last = count;
      page.mesh.write(vertices);
      this.stats.uploaded += vertices.byteLength;
      instances[0] = this.identity;
    }
  }
  destroy() {
    this.ticket?.release();
    for (const p of this.pages) p.mesh.destroy();
    this.pages.length = 0;
    this.batches.length = 0;
    this.material.destroy();
  }
}
