import type { MeshData, Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Material, Renderer } from "@crystal/renderer";
import type { ResourceScope } from "@crystal/resources";
import { WorkLights } from "./lamps.ts";
import { quarrySite } from "./terrain.ts";

type Factory = Pick<Renderer, "createMesh" | "createMaterial">;
type Ground = (x: number, z: number) => number;
interface Group {
  batch: Batch;
  all: readonly Instance[];
  shown: Instance[];
  radius2: number;
  faces: number;
}
interface Options {
  range?: number;
  variant?: number;
  dynamic?: boolean;
  shadow?: boolean;
}
const [cx, , cz] = quarrySite;

function select({ batch, all, shown, radius2 }: Group, [x, y, z]: Vec3) {
  let count = 0;
  let changed = false;
  for (const item of all) {
    const m = item.model;
    const dx = x - m[12],
      dy = y - m[13],
      dz = z - m[14];
    if (dx * dx + dy * dy + dz * dz > radius2) continue;
    if (shown[count] !== item) {
      shown[count] = item;
      changed = true;
    }
    count++;
  }
  if ((changed || shown.length !== count) && batch.revision !== undefined) batch.revision++;
  shown.length = count;
  return count;
}

export class Yard {
  readonly lamps = new WorkLights();
  private readonly groups: Group[] = [];
  private readonly materials = new Map<number, Material>();
  private readonly renderer: Factory;
  private readonly scope: ResourceScope;
  private readonly height: Ground;
  private readonly list: Batch[] = [];
  private instances = 0;
  private triangles = 0;
  private bytes = 0;
  private released = false;
  constructor(renderer: Factory, height: Ground, scope: ResourceScope) {
    this.renderer = renderer;
    this.scope = scope;
    this.height = height;
    scope.defer(() => {
      this.released = true;
      this.groups.length = this.list.length = this.instances = this.triangles = this.bytes = 0;
      this.lamps.destroy();
      this.materials.clear();
    });
  }
  ground(x: number, z: number): Vec3 {
    const y = this.height(cx + x, cz + z);
    if (!Number.isFinite(y)) throw RangeError("Invalid quarry height");
    return [cx + x, y, cz + z];
  }
  add(data: MeshData, all: readonly Instance[], options: Options = {}) {
    const { variant = 1300, dynamic = false, range = Infinity, shadow = true } = options;
    let pbr = this.materials.get(variant);
    if (!pbr) {
      pbr = this.scope.own(this.renderer.createMaterial({ variant }));
      this.materials.set(variant, pbr);
    }
    const mesh = this.scope.own(this.renderer.createMesh(data));
    const shown: Instance[] = [];
    const batch: Batch = { mesh, instances: shown, pbr, surface: "custom", castShadow: shadow };
    if (!dynamic) batch.revision = 0;
    this.groups.push({ batch, all, shown, radius2: range * range, faces: data.indices.length / 3 });
    this.bytes += data.vertices.byteLength + data.indices.byteLength;
  }
  visible(eye: Vec3) {
    if (this.released) throw Error("Quarry has been released");
    this.instances = this.triangles = this.list.length = 0;
    this.lamps.select(eye);
    const dx = eye[0] - cx,
      dy = eye[1] - quarrySite[1],
      dz = eye[2] - cz;
    if (dx * dx + dy * dy + dz * dz > 17500 ** 2) return this.list;
    for (const group of this.groups) {
      const count = select(group, eye);
      if (count) this.list.push(group.batch);
      this.instances += count;
      this.triangles += count * group.faces;
    }
    return this.list;
  }
  inspect() {
    return {
      meshes: this.groups.length,
      materials: this.materials.size,
      bytes: this.bytes,
      instances: this.instances,
      batches: this.list.length,
      triangles: this.triangles,
    };
  }
}
