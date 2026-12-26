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
import { distantCarrier, distantGate, distantKite, distantPort } from "./horizon.ts";
import { loadingDock } from "./jetty.ts";
import { gondola } from "./keel.ts";
import { aerostat } from "./lift.ts";
import { navigation } from "./lights.ts";
import { eastport } from "./port.ts";
import { type Allows, carrier, gate, harbor, type Landing, mast, moored } from "./routes.ts";
import { fins } from "./tail.ts";
import { markers } from "./wayside.ts";

export { trafficColliders } from "./collision.ts";
export { trafficSurfaceWGSL } from "./finish.ts";
export { courierAt, lanes } from "./flights.ts";
export { trafficSites } from "./routes.ts";

export function createTraffic(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  heightAt: HeightAt,
  allows: Allows,
) {
  return ResourceScope.build((scope) => {
    const groups: { row: Row; range: number; near: number; center?: Vec3 }[] = [],
      layers: Row[] = [];
    const paints = new Map<number, Material>();
    let closed = false;
    scope.defer(() => {
      for (const { row } of groups) row.instances.length = 0;
      layers.length = groups.length = 0;
      paints.clear();
      closed = true;
    });
    const area = (center?: Vec3, near = 0, limit = 18300): Landing => ({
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
        if (near > 0) row.castShadow = false;
        groups.push({ row, range: Math.min(limit, range), ...(center && { center }), near });
        return row;
      },
    });
    const yard = area();
    const ship = area(carrier, 0, 5160);
    const port = area(harbor, 0, 4690);
    aerostat(ship);
    fins(ship);
    gondola(ship);
    freight(ship);
    const rotate = engines(ship);
    const unload = dock(ship);
    marina(ship);
    const cross = windgate(area(gate, 0, 4310));
    eastport(port);
    const transfer = loadingDock(port);
    const drift = beacon(area(mast, 0, 3210));
    distantCarrier(area(carrier, 5160));
    distantGate(area(gate, 4310, 10100));
    distantPort(area(harbor, 4690, 9510));
    distantKite(area(mast, 3210, 10700));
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
      if (
        !eye.every(Number.isFinite) ||
        !craft.every(Number.isFinite) ||
        !Number.isFinite(time) ||
        !(active >= 0 && active <= 1) ||
        !(eclipse >= 0 && eclipse <= 1)
      )
        throw RangeError("Invalid traffic state");
      layers.length = 0;
      rotate(time, active);
      unload(time, active);
      cross(time, active);
      transfer(time, active);
      drift(time);
      lamps.update(eye, active, eclipse, flight(eye, time));
      sound?.(time, craft);
      for (const { row, range, near, center } of groups) {
        if (center) {
          const dx = center[0] - eye[0],
            dy = center[1] - eye[1],
            dz = center[2] - eye[2];
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= near * near && d2 < range * range) layers.push(row);
          continue;
        }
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
