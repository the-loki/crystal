import type { Vec3 } from "@crystal/geometry";
import type { Material, Renderer } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import type { Row } from "../solar/frame.ts";
import { model, world, type Yard } from "./alignment.ts";
import { tracking } from "./array.ts";
import { crossing } from "./deck.ts";
import { gantry } from "./gantry.ts";
import { lanes } from "./lanes.ts";
import { lanterns } from "./lights.ts";
import { portals } from "./portals.ts";
import { rail } from "./rail.ts";
import { shelf } from "./shelf.ts";
import { towers } from "./support.ts";
import { markers, suspension } from "./suspension.ts";
import { traffic } from "./traffic.ts";
import { tram } from "./tram.ts";
import { vanes } from "./vanes.ts";
import { weather } from "./weather.ts";

export { gorgeColliders } from "./collision.ts";
export { gorgeSurfaceWGSL } from "./finish.ts";
export { gorgeSite } from "./weather.ts";
export function createGorge(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  heightAt: (x: number, z: number) => number,
) {
  return ResourceScope.build((scope) => {
    const groups: { row: Row; range: number }[] = [],
      visible: Row[] = [];
    const materials = new Map<number, Material>();
    let closed = false;
    scope.defer(() => {
      closed = true;
      for (const { row } of groups) row.instances.length = 0;
      groups.length = visible.length = 0;
      materials.clear();
    });
    const yard: Yard = {
      ground(u, v) {
        const [x, , z] = world(u, 0, v);
        return heightAt(x, z);
      },
      add(data, models = [model()], variant = 1700, range = 15500) {
        let pbr = materials.get(variant);
        if (!pbr) {
          pbr = scope.own(renderer.createMaterial({ variant }));
          materials.set(variant, pbr);
        }
        const row: Row = {
          mesh: scope.own(renderer.createMesh(data)),
          pbr,
          instances: models.map((model) => ({ model })),
          surface: "custom",
          revision: 0,
        };
        groups.push({ row, range });
        return row;
      },
    };
    towers(yard);
    gantry(yard);
    crossing(yard);
    lanes(yard);
    suspension(yard);
    portals(yard);
    shelf(yard);
    const updatePad = weather(yard);
    const guide = markers(yard);
    const wind = vanes(yard);
    const tracker = tracking(yard);
    const trains = rail(yard);
    const vehicles = traffic(yard);
    const inspectors = tram(yard);
    const illuminate = lanterns();
    let lamps: ReturnType<typeof illuminate> = [];
    function update(eye: Vec3, time: number, active: number, craft: Vec3): readonly Row[] {
      if (closed) throw Error("Gorge released");
      const d = Math.hypot(eye[0] + 7768, eye[1] - 465, eye[2] - 6392);
      visible.length = 0;
      if (d >= 15500) {
        lamps = [];
        return visible;
      }
      lamps = illuminate(d, active);
      updatePad(active);
      guide(active);
      wind(active);
      tracker(time, active, craft);
      if (d < 5100) trains(time);
      if (d < 4300) inspectors(time);
      if (d < 3250) vehicles(time);
      for (const { row, range } of groups) if (d < range) visible.push(row);
      return visible;
    }
    return { update, lights: () => (closed ? [] : lamps) };
  });
}
