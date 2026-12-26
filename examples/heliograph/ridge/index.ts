import type { Batch, Material, Renderer, Vec3 } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { instrument, towerHulls } from "./instrument.ts";
import { lights } from "./lights.ts";
import { type Collider, type HeightAt, type Mount, ridgeSite } from "./site.ts";
import { sondes, winchHulls } from "./sondes.ts";
import { deckHulls, station } from "./station.ts";
import { tram, tramHulls } from "./tram.ts";
import { walkways } from "./walkways.ts";

export { ridgeSurfaceWGSL } from "./finish.ts";
export { ridgeSite };

export function ridgeColliders(): readonly Collider[] {
  const hulls: Collider[] = [];
  towerHulls(hulls);
  deckHulls(hulls);
  tramHulls(hulls);
  winchHulls(hulls);
  return hulls;
}

export function createRidge(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  heightAt: HeightAt,
) {
  return ResourceScope.build((scope) => {
    const lamps = lights();
    const palette = new Map<number, Material>();
    const layers: { batch: Batch; start: number; end: number }[] = [];
    const visible: Batch[] = [];
    let disposed = false;
    const add: Mount = ({
      name,
      model,
      poses,
      variant = 1800,
      near = 20000,
      distant,
      moving = false,
      shadow = !moving,
    }) => {
      let pbr = palette.get(variant);
      if (!pbr) {
        pbr = scope.own(renderer.createMaterial({ variant }));
        palette.set(variant, pbr);
      }
      const instances = poses.map((model, i) => ({ model, motionId: `ridge/${name}/${i}` }));
      const mesh = scope.own(renderer.createMesh(model.finish()));
      const batch: Batch = { mesh, instances, surface: "custom", pbr, castShadow: shadow };
      if (!moving) batch.revision = 0;
      layers.push({ batch, start: 0, end: distant?.from ?? near });
      if (distant) {
        const proxy = scope.own(renderer.createMesh(distant.model.finish()));
        layers.push({ batch: { ...batch, mesh: proxy }, start: distant.from, end: near });
      }
      return instances;
    };
    const progress = station(add, heightAt);
    const wind = walkways(add);
    const track = instrument(add, heightAt);
    const shuttle = tram(add, heightAt);
    const drift = sondes(add, heightAt);
    scope.defer(() => {
      disposed = true;
      layers.length = visible.length = lamps.visible.length = 0;
      palette.clear();
    });
    function update(eye: Vec3, time: number, active: number, craft: Vec3, eclipse: number) {
      if (disposed) throw Error("Ridge released");
      if (
        !eye.every(Number.isFinite) ||
        !craft.every(Number.isFinite) ||
        !Number.isFinite(time) ||
        !(active >= 0 && active <= 1) ||
        !(eclipse >= 0 && eclipse <= 1)
      )
        throw RangeError("Invalid ridge state");
      track(time, active, craft);
      progress(active);
      wind(time);
      shuttle(time);
      drift(time, active);
      lamps.update(eye, active, eclipse);
      const distance = Math.hypot(
        eye[0] - ridgeSite[0],
        eye[1] - ridgeSite[1],
        eye[2] - ridgeSite[2],
      );
      visible.length = 0;
      for (const { start, end, batch } of layers)
        if (distance >= start && distance < end) visible.push(batch);
      return visible;
    }
    return { update, lights: () => lamps.visible };
  });
}
