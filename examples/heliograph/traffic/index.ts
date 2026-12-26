import type { Vec3 } from "@crystal/geometry";
import type { Material, Renderer } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import type { HeightAt } from "../flight/terrain.ts";
import type { Row } from "../solar/frame.ts";
import { beacon } from "./beacon.ts";
import { freight } from "./cargo.ts";
import { couriers } from "./courier.ts";
import { marina } from "./depot.ts";
import { dock } from "./dock.ts";
import { engines } from "./engines.ts";
import { windgate } from "./gate.ts";
import { loadingDock } from "./jetty.ts";
import { gondola } from "./keel.ts";
import { aerostat } from "./lift.ts";
import { navigation } from "./lights.ts";
import { eastport } from "./port.ts";
import { type Allows, type Landing, moored } from "./routes.ts";
import { fins } from "./tail.ts";
import { markers } from "./wayside.ts";

export { trafficSurfaceWGSL } from "./finish.ts";
export { courierAt, lanes } from "./flights.ts";
export { trafficSites } from "./routes.ts";

export function createTraffic(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  heightAt: HeightAt,
  allows: Allows,
) {
  return ResourceScope.build((scope) => {
    const groups: { row: Row; range: number }[] = [],
      layers: Row[] = [];
    const paints = new Map<number, Material>();
    let closed = false;
    scope.defer(() => {
      for (const { row } of groups) row.instances.length = 0;
      layers.length = groups.length = 0;
      paints.clear();
      closed = true;
    });
    const yard: Landing = {
      heightAt,
      allows,
      add(data, models = [moored()], variant = 2001, range = 18300) {
        let pbr = paints.get(variant);
        if (!pbr) {
          pbr = scope.own(renderer.createMaterial({ variant }));
          paints.set(variant, pbr);
        }
        const row: Row = {
          mesh: scope.own(renderer.createMesh(data)),
          pbr,
          instances: models.map((model) => ({ model })),
          revision: 0,
          surface: "custom",
        };
        groups.push({ row, range });
        return row;
      },
    };
    aerostat(yard);
    fins(yard);
    gondola(yard);
    freight(yard);
    const rotate = engines(yard);
    const unload = dock(yard);
    marina(yard);
    const cross = windgate(yard);
    eastport(yard);
    const transfer = loadingDock(yard);
    const drift = beacon(yard);
    const flight = couriers(yard);
    const sound = markers(yard);
    const lamps = navigation(yard);
    scope.defer(() => {
      lamps.visible.length = 0;
    });
    function update(
      eye: Vec3,
      time: number,
      active: number,
      craft: Vec3,
      eclipse: number,
    ): readonly Row[] {
      if (closed) throw Error("Air traffic released");
      layers.length = 0;
      rotate(time, active);
      unload(time, active);
      cross(time, active);
      transfer(time, active);
      drift(time);
      lamps.update(eye, active, eclipse, flight(eye, time));
      sound?.(time, craft);
      for (const { row, range } of groups) {
        for (const { model: m } of row.instances) {
          const dx = m[12] - eye[0],
            dy = m[13] - eye[1],
            dz = m[14] - eye[2];
          if (dx * dx + dy * dy + dz * dz <= range * range) {
            layers.push(row);
            break;
          }
        }
      }
      return layers;
    }
    return { update, lights: () => lamps.visible };
  });
}
