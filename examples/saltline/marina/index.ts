import type { Batch, Material, MeshData, Renderer, Vec3 } from "@crystal/renderer";
import { flagshipHull, type Hull, launchHull, racer } from "./hull.ts";
import { jetty } from "./jetty.ts";
import { birds, boating, marinas } from "./layout.ts";
import { Fleet } from "./motion.ts";
import { cutter, finishFleet, regattaFlagship } from "./regatta.ts";
import { buoy, cover, gull, launch, sails, sloop } from "./smallcraft.ts";
import { wake } from "./wake.ts";
import { yacht } from "./yacht.ts";

export { seaHeight } from "./motion.ts";
export { marinaSurfaceWGSL } from "./surface.ts";

// One packed upload supplies the clock and the XZ waterline of every nearby vessel.
function writeContacts(
  data: Float32Array,
  groups: readonly [Fleet, Hull][],
  time: number,
  eye: Vec3,
) {
  let at = 4;
  for (const [fleet, hull] of groups) {
    for (const { model: m } of fleet.visible) {
      const d = Math.hypot(m[12] - eye[0], m[14] - eye[2]);
      if (d >= 361) continue;
      const scale = Math.hypot(m[8], m[10]);
      data[at] = m[12];
      data[at + 1] = m[14];
      data[at + 2] = m[8] / scale;
      data[at + 3] = m[10] / scale;
      data[at + 4] = 0.5 * scale * hull.length;
      data[at + 5] = 0.5 * scale * hull.beam;
      data[at + 6] = Math.min(1, (361 - d) / 109);
      at += 8;
    }
  }
  data[0] = time;
  data[1] = (at - 4) / 8;
}

type Port = Pick<Renderer, "createMesh" | "createMaterial">;
export function createMarina(renderer: Port) {
  const batches: Batch[] = [],
    fleets: Fleet[] = [];
  const materials = new Map<number, Material>();
  let released = false;
  const hulls: [Fleet, Hull][] = [];
  let waterlines: Float32Array<ArrayBuffer>;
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
    writeContacts(waterlines, hulls, t, camera);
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
    const flagship = attach(yacht(true), 320, true);
    const flag = attach(regattaFlagship()),
      canvas = attach(sails(), 321);
    finishFleet(flag, sailboats, canvas);
    hulls.push([flag, cutter]);
    hulls.push([flagship, flagshipHull], [sailboats, racer], [runners, launchHull]);
    boating(
      flagship,
      attach(yacht(false)),
      attach(wake(flagshipHull), 322),
      sailboats,
      canvas,
      runners,
      attach(wake(racer), 322),
      attach(wake(launchHull), 322),
    );
    marinas(attach(jetty(), 320, true), sailboats, runners, attach(buoy()), attach(cover()));
    birds(attach(gull()), attach(gull(true)));
    waterlines = new Float32Array(4 + hulls.reduce((n, [fleet]) => n + fleet.size * 8, 0));
    update(0, [0, 49, 0]);
  } catch (error) {
    destroy();
    throw error;
  }
  return { batches, update, destroy, waterlines };
}
