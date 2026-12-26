import type { Batch, Material, MeshData, Renderer, Vec3 } from "@crystal/renderer";
import { flagshipHull, launchHull, racer } from "./hull.ts";
import { jetty } from "./jetty.ts";
import { birds, boating, marinas } from "./layout.ts";
import { Fleet } from "./motion.ts";
import { buoy, cover, gull, launch, sails, sloop } from "./smallcraft.ts";
import { wake } from "./wake.ts";
import { yacht } from "./yacht.ts";

export { seaHeight } from "./motion.ts";
export { marinaSurfaceWGSL } from "./surface.ts";

type Port = Pick<Renderer, "createMesh" | "createMaterial">;
export function createMarina(renderer: Port) {
  const batches: Batch[] = [],
    fleets: Fleet[] = [];
  const materials = new Map<number, Material>();
  let released = false;
  function attach(data: MeshData, variant = 320, castShadow = false) {
    const transparent = variant === 322;
    let pbr = materials.get(variant);
    if (!pbr) {
      pbr = renderer.createMaterial({ variant, opacity: transparent ? 0.883 : 1 });
      materials.set(variant, pbr);
    }
    const fleet = new Fleet();
    fleets.push(fleet);
    batches.push({
      mesh: renderer.createMesh(data),
      pbr,
      surface: "custom",
      castShadow,
      transparent,
      instances: fleet.visible,
    });
    return fleet;
  }
  function update(t: number, camera: Vec3) {
    if (released) throw Error("Marina was released");
    if (!Number.isFinite(t) || camera.length !== 3 || !camera.every(Number.isFinite))
      throw RangeError("Invalid marina time or camera");
    for (const fleet of fleets) fleet.update(t, camera);
  }
  function destroy() {
    if (released) return;
    released = true;
    for (const batch of batches) batch.mesh.destroy();
    for (const material of materials.values()) material.destroy();
  }
  try {
    const sailboats = attach(sloop()),
      runners = attach(launch());
    boating(
      attach(yacht(true), 320, true),
      attach(yacht(false)),
      attach(wake(flagshipHull), 322),
      sailboats,
      attach(sails(), 321),
      runners,
      attach(wake(racer), 322),
      attach(wake(launchHull), 322),
    );
    marinas(attach(jetty(), 320, true), sailboats, runners, attach(buoy()), attach(cover()));
    birds(attach(gull()), attach(gull(true)));
    update(0, [0, 49, 0]);
  } catch (error) {
    destroy();
    throw error;
  }
  return { batches, update, destroy };
}
