import type { Optional } from "@crystal/core";
import type { Plant } from "@crystal/flora";
import { transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Renderer } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";
import type { Library } from "@crystal/scenery";
import { causeway } from "./causeway.ts";
import { clock } from "./clock.ts";
import { cloister } from "./cloister.ts";
import { drift } from "./drift.ts";
import { falls } from "./falls.ts";
import { gatehouse } from "./gatehouse.ts";
import { platform } from "./ground.ts";
import { growth } from "./growth.ts";
import { engrave } from "./inlay.ts";
import type { Update } from "./kit.ts";
import { type Kind, type Site, types } from "./kit.ts";
import { lamps } from "./lights.ts";
import { meridian } from "./meridian.ts";
import { pennants } from "./pennants.ts";
import { sentinels } from "./sentinel.ts";
import { shrines } from "./shrines.ts";
import { gates, thresholds } from "./thresholds.ts";
import { votives } from "./votives.ts";
import { waterwheel } from "./wheel.ts";

export { templeSurfaceWGSL } from "./finish.ts";

export function createTemple(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  art: Pick<Library, "surface">,
  { memory }: { device?: GPUDevice; memory?: Memory } = {},
) {
  const plants: Plant[] = [],
    batches: Batch[] = [];
  const materials = new Map<Kind, Pick<Batch, "pbr" | "albedoMap">>();
  const stats = { batches: 0, instances: 0, triangles: 0, bytes: 0, plants: 0 };
  let closed = false,
    ticket: Optional<Reservation>;
  function material(kind: Kind) {
    const old = materials.get(kind);
    if (old) return old;
    const variant = types[kind];
    const m =
      kind === "floor" || kind === "blocks" || kind === "moss" || kind === "slate"
        ? art.surface(kind === "slate" ? "moss" : kind, {
            variant,
            normalScale: kind === "slate" ? 0.38 : 0.73,
          })
        : { pbr: renderer.createMaterial({ variant }) };
    materials.set(kind, m);
    return m;
  }
  const site: Site = {
    plants,
    add(kind, data, matrices = [transform()]) {
      const n = matrices.length;
      stats.instances += n;
      stats.bytes += data.vertices.byteLength + data.indices.byteLength;
      stats.triangles += (n * data.indices.length) / 3;
      const transparent = kind === "falls" || kind === "halo";
      const row = {
        ...material(kind),
        surface: "custom" as const,
        transparent,
        castShadow: !transparent && kind !== "leaves",
        revision: 0,
        instances: matrices.map((model) => ({ model })),
        mesh: renderer.createMesh(data),
      };
      batches.push(row);
      return row;
    },
  };
  function destroy() {
    if (closed) return;
    closed = true;
    ticket?.release();
    for (const { mesh } of batches) mesh.destroy();
    for (const { pbr } of materials.values()) pbr?.destroy();
    materials.clear();
    batches.length = plants.length = animated.length = 0;
  }
  const animated: Update[] = [];
  function update(eye: Vec3, time: number, storm = 0, release?: Vec3) {
    if (closed) throw Error("Temple has been disposed");
    for (const run of animated) run(eye, time, storm, release);
  }
  try {
    platform(site);
    causeway(site);
    engrave(site);
    sentinels(site);
    meridian(site);
    thresholds(site);
    gatehouse(site, gates[1][0]);
    cloister(site);
    animated.push(pennants(site));
    falls(site);
    animated.push(waterwheel(site));
    growth(site);
    drift(site);
    animated.push(lamps(site), votives(site));
    // Let the gates and arcades establish depth before filling the skyline.
    // Preserve planting order because the grove seeds each instance in sequence.
    animated.push(clock(site));
    const ivy: Plant[] = [];
    shrines({ ...site, plants: ivy });
    plants.unshift(...ivy);
    stats.batches = batches.length;
    stats.plants = plants.length;
    if (memory) {
      const matrices = new Set(batches.flatMap((row) => row.instances.map((i) => i.model)));
      ticket = memory.reserve("Temple transforms", { ram: matrices.size * 64 });
    }
    return { batches, plants, stats, update, destroy };
  } catch (e) {
    destroy();
    throw e;
  }
}
