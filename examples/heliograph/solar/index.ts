import { transform, type Vec3 } from "@crystal/geometry";
import type { Material, Renderer } from "@crystal/renderer";
import { apron } from "./apron.ts";
import { campus } from "./campus.ts";
import { control } from "./control.ts";
import { cooling } from "./cooling.ts";
import { domes } from "./domes.ts";
import { field } from "./field.ts";
import { hub, origin, type Row, type Site, type Update } from "./frame.ts";
import { instrument } from "./instrument.ts";
import { floodlights } from "./lights.ts";
import { pavement } from "./pavement.ts";
import { plant } from "./plant.ts";
import { collector } from "./receiver.ts";
import { signs } from "./signs.ts";
import { steam } from "./steam.ts";

export { solarColliders } from "./collision.ts";
export { solarSurfaceWGSL } from "./finish.ts";
export { solarSite } from "./frame.ts";

export function createSolar(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  heightAt: Site["heightAt"],
) {
  const axis = transform(hub),
    light = floodlights(axis);
  const rows: Row[] = [],
    systems: Update[] = [],
    materials = new Map<number, Material>();
  let destroyed = false;
  const site: Site = {
    heightAt,
    add(data, models = [transform(origin)], variant = 1400) {
      let pbr = materials.get(variant);
      if (!pbr) {
        pbr = renderer.createMaterial({ variant });
        materials.set(variant, pbr);
      }
      const row: Row = {
        surface: "custom",
        pbr,
        mesh: renderer.createMesh(data),
        instances: models.map((model) => ({ model })),
        revision: 0,
      };
      rows.push(row);
      return row;
    },
  };
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    light.visible.length = 0;
    systems.length = 0;
    for (const row of rows) {
      row.mesh.destroy();
      row.instances.length = 0;
    }
    rows.length = 0;
    for (const p of materials.values()) p.destroy();
    materials.clear();
  }
  try {
    pavement(site);
    plant(site);
    campus(site);
    apron(site);
    signs(site);
    systems.push(
      control(site),
      instrument(site, axis),
      collector(site),
      domes(site),
      cooling(site),
      field(site),
      steam(site),
    );
    function update(
      eye: Vec3,
      time: number,
      active: number,
      eclipse: number,
      darkness = eclipse,
    ): readonly Row[] {
      if (destroyed) throw Error("Solar station destroyed");
      for (const sample of systems) sample(eye, time, active, eclipse);
      light.update(eye, time, active, darkness);
      return rows;
    }
    return { update, destroy, lights: () => light.visible };
  } catch (error) {
    destroy();
    throw error;
  }
}
