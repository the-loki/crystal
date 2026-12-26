import { transform } from "@crystal/geometry";
import type { Batch, Instance, Material, Renderer } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { body, mountLens, sockets } from "./body.ts";
import { nozzle } from "./engine.ts";
import { finish, type Kind } from "./finish.ts";
import { Kit } from "./kit.ts";
import { arm, skid } from "./landing.ts";
import { fan, intake } from "./lift.ts";
import { type Controls, rig } from "./motion.ts";
import { observatory } from "./optics.ts";
import { pods } from "./power.ts";
import { cheek, scanner, yoke } from "./scanner.ts";
import { spinePanel, stern } from "./stern.ts";
import { tip, wing } from "./wing.ts";

export { craftSurfaceWGSL } from "./finish.ts";
export { gearClearance } from "./landing.ts";
export type { Controls } from "./motion.ts";

function* assembly() {
  const builders = { body, side: pods, tip, fan, nozzle, scanner, yoke, arm, skid } as const;
  for (const name of Object.keys(builders) as (keyof typeof builders)[]) {
    const kit = new Kit(name);
    builders[name](kit);
    if (name === "body") {
      spinePanel(kit);
      observatory(kit);
      mountLens(kit);
    }
    if (name === "side") {
      stern(kit);
      wing(kit);
      intake(kit);
      cheek(kit);
      sockets(kit);
    }
    yield* kit.build();
  }
}

export interface Craft {
  readonly batches: readonly Batch[];
  update(model: Float32Array, controls: Controls): void;
  destroy(): void;
}

let serial = 0;
export function createCraft(renderer: Pick<Renderer, "createMaterial" | "createMesh">): Craft {
  return ResourceScope.build((scope) => {
    const id = ++serial;
    const { frames, update: pose } = rig();
    const materials = new Map<Kind, Material>();
    const batches: Batch[] = [];
    const petals: Instance[] = [],
      jets: Instance[] = [],
      scanLights: Instance[] = [],
      beacons: Instance[] = [];
    for (const { kind, bone, data } of assembly()) {
      const [variant, roughness, metallic, emissive] = finish[kind];
      const mesh = scope.own(renderer.createMesh(data));
      let pbr = materials.get(kind);
      if (!pbr) {
        pbr = scope.own(
          renderer.createMaterial({ variant, opacity: kind === "visor" ? 0.365 : 1 }),
        );
        materials.set(kind, pbr);
      }
      const instances = frames[bone].map((model, i) => ({
        model,
        roughness,
        metallic,
        emissive,
        motionId: `helio/${id}/${bone}/${kind}/${i}`,
      }));
      if (kind === "core") jets.push(...instances);
      if (kind === "petal") petals.push(...instances);
      if (kind === "beacon") beacons.push(...instances);
      if (kind === "light") {
        if (bone === "scanner" || bone === "body") scanLights.push(...instances);
        if (bone === "tip") {
          Object.assign(instances[0], { tint: [1, 0.038, 0.005], emissive: 3.2 });
          Object.assign(instances[1], { tint: [0.022, 0.868, 0.324], emissive: 3.2 });
        }
      }
      batches.push({
        mesh,
        pbr,
        instances,
        surface: "custom",
        transparent: kind === "visor",
        castShadow: kind !== "visor",
      });
    }
    let released = false;
    scope.defer(() => {
      released = true;
    });
    function update(model: Float32Array, c: Controls) {
      if (released) throw Error("Aircraft has been released");
      pose(model, c);
      const pulse = 0.36 + 5.91 * (0.5 + 0.5 * Math.cos(c.time * 5.04)) ** 18;
      for (const lamp of beacons) lamp.emissive = pulse;
      for (const light of scanLights)
        light.emissive = 0.61 + c.scan * (2.92 + 0.58 * Math.sin(c.time * 11));
      for (const jet of jets) jet.emissive = 0.52 + 3 * c.throttle + 7.9 * c.boost;
      for (const plate of petals) plate.emissive = 0.015 + 0.17 * c.throttle + 0.382 * c.boost;
    }
    update(transform(), {
      time: 0,
      pitch: 0,
      bank: 0,
      hover: 0,
      boost: 0,
      scan: 0,
      gear: 0,
      throttle: 0,
    });
    return { batches, update };
  });
}
