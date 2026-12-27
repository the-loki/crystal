import { merge } from "@crystal/geometry";
import type { Batch, Instance, Material, Renderer } from "@crystal/renderer";
import type { ResourceScope } from "@crystal/resources";
import { channel } from "./channel.ts";
import { dock } from "./dock.ts";
import { narrows } from "./narrows.ts";
import { observatory } from "./observatory.ts";
import { pans } from "./pans.ts";
import { finishes, type Place } from "./parts.ts";
import { localPaint, sampler } from "./sampler.ts";
import { works } from "./works.ts";

export type Port = Pick<Renderer, "createMesh" | "createMaterial">;

export function station(renderer: Port, scope: ResourceScope, batches: Batch[], route: boolean) {
  const coatings = new Map<number, Material>();
  const lamps: Instance[] = [];
  const place: Place = (id, parts, models, moving = false) => {
    for (const [finish, pieces] of parts.sections) {
      const hull = id === "sampler" && finish === "enamel";
      const variant = hull ? 1514 : finishes[finish];
      let pbr = coatings.get(variant);
      if (!pbr) {
        pbr = scope.own(renderer.createMaterial({ variant }));
        coatings.set(variant, pbr);
      }
      const data = merge(pieces);
      if (hull) localPaint(data);
      const mesh = scope.own(renderer.createMesh(data));
      const instances: Instance[] = models.map((model, i) => ({
        model,
        motionId: `lagoon/${id}/${finish}/${i}`,
      }));
      const lamp = finish === "lamp";
      if (lamp) lamps.push(...instances);
      const fixed = !moving && !lamp;
      const batch: Batch = {
        mesh,
        pbr,
        surface: "custom",
        instances,
        castShadow: fixed && (finish === "enamel" || finish === "alloy"),
      };
      if (fixed) batch.revision = 0;
      batches.push(batch);
    }
  };
  narrows(place);
  dock(place);
  pans(place);
  const survey = route ? sampler(place) : undefined;
  const drift = channel(place);
  const swing = observatory(place);
  const lift = works(place);
  return (time: number, active: number) => {
    survey?.(time);
    swing(time, active);
    drift(time);
    lift(time, active);
    const intensity = 1.42 + active * (6 + Math.sin(time * 3) * 1.68);
    for (const lamp of lamps) lamp.emissive = intensity;
  };
}
