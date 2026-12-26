import type { Optional } from "@crystal/core";
import type { Plant } from "@crystal/flora";
import { transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Mesh, Renderer } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";
import type { Library } from "@crystal/scenery";
import { relief } from "./relief.ts";
import { bedrock } from "./rocks.ts";
import { roots } from "./roots.ts";
import { shelves } from "./shelves.ts";
import { type Part, type Site, type Update, variants } from "./site.ts";
import { reservoir } from "./water.ts";

export { wildSurfaceWGSL } from "./surface.ts";

export function createWild(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  art: Pick<Library, "surface" | "mesh" | "detail">,
  { memory }: { device?: GPUDevice; memory?: Memory } = {},
) {
  const plants: Plant[] = [],
    batches: Batch[] = [],
    animated: Update[] = [];
  const owned: Mesh[] = [];
  const materials = new Map<Part, Pick<Batch, "pbr" | "albedoMap">>();
  const stats = {
    batches: 0,
    instances: 0,
    triangles: 0,
    bytes: 0,
    plants: 0,
    rocks: 0,
    nearRocks: 0,
    farRocks: 0,
  };
  let ticket: Optional<Reservation>,
    closed = false;
  function material(part: Part) {
    const old = materials.get(part);
    if (old) return old;
    const variant = variants[part];
    const name =
      part === "bluff"
        ? "moss"
        : part === "shelf"
          ? "earth"
          : part === "rock"
            ? "rocks"
            : undefined;
    const m = name
      ? art.surface(name, { variant, normalScale: part === "rock" ? 0.83 : 0.561 })
      : { pbr: renderer.createMaterial({ variant }) };
    materials.set(part, m);
    return m;
  }
  const site: Site = {
    plants,
    add(part, data, matrices = [transform()]) {
      const transparent = part === "foam" || part === "mist";
      const mesh = "destroy" in data ? data : renderer.createMesh(data);
      if (!("destroy" in data)) {
        owned.push(mesh);
        stats.bytes += data.vertices.byteLength + data.indices.byteLength;
        stats.triangles += (matrices.length * data.indices.length) / 3;
      }
      const row = {
        ...material(part),
        surface: "custom" as const,
        transparent,
        castShadow: !transparent && part !== "pool" && part !== "ridge",
        revision: 0,
        instances: matrices.map((model) => ({ model })),
        mesh,
      };
      batches.push(row);
      stats.instances += matrices.length;
      return row;
    },
  };
  function destroy() {
    if (closed) return;
    closed = true;
    ticket?.release();
    for (const mesh of owned) mesh.destroy();
    for (const m of materials.values()) m.pbr?.destroy();
    owned.length = batches.length = plants.length = animated.length = 0;
    stats.nearRocks = stats.farRocks = 0;
    materials.clear();
  }
  function update(eye: Vec3, time: number) {
    if (closed) throw Error("Wild scenery has been disposed");
    for (const animate of animated) animate(eye, time);
  }
  try {
    reservoir(site);
    relief(site);
    animated.push(bedrock(site, art, shelves(site), stats));
    roots(site);
    stats.instances += stats.rocks;
    stats.plants = plants.length;
    stats.batches = batches.length;
    ticket = memory?.reserve("Wild transforms", { ram: stats.instances * 64 });
    return { stats, plants, batches, destroy, update };
  } catch (e) {
    destroy();
    throw e;
  }
}
