import { type MeshData, transform } from "@crystal/geometry";
import type { Batch, Instance, Renderer } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { approach, repeater } from "./approach.ts";
import { caution, warn } from "./brow.ts";
import { canopy } from "./canopy.ts";
import { coaming } from "./coaming.ts";
import { actuate, handle, rotor } from "./console.ts";
import { course, dial, propulsion } from "./dial.ts";
import { displays } from "./displays.ts";
import { finish, interior } from "./finish.ts";
import { lamps, landing } from "./locks.ts";
import { indicate, primary } from "./primary.ts";
import { type Instruments, mount, readout, validate } from "./state.ts";

export type { Instruments };

export function createCockpit(renderer: Pick<Renderer, "createMesh" | "createMaterial">) {
  return ResourceScope.build((scope) => {
    const batches: Batch[] = [];
    let bytes = 0,
      triangles = 0;
    scope.defer(() => {
      batches.length = 0;
      bytes = triangles = 0;
    });
    function add(data: MeshData, variant: number) {
      if (variant < 2410 && variant !== 2402 && variant !== 2405) finish(data);
      const mesh = scope.own(renderer.createMesh(data));
      const pbr = scope.own(
        renderer.createMaterial({ variant, surfaceWGSL: variant >= 2410 ? displays : interior }),
      );
      const item: Instance = { model: transform() };
      batches.push({ mesh, pbr, castShadow: false, surface: "custom", instances: [item] });
      bytes += data.vertices.byteLength + data.indices.byteLength;
      triangles += data.indices.length / 3;
      return item;
    }
    const bow = add(canopy(), 2400);
    const dash = add(coaming(), 2401);
    const indicators = add(lamps(), 2402);
    const grip = add(handle(), 2403);
    const scanner = add(rotor(), 2404);
    const brow = add(caution(), 2405);
    const lcd = add(primary(), 2410);
    const left = add(dial(-1), 2411);
    const right = add(dial(1), 2412);
    const approachDisplay = add(repeater(), 2413);
    function update(obs: Instruments): readonly Batch[] {
      validate(obs);
      const { eye, flight, target } = obs;
      const nav = readout(eye, flight, target);
      if (!batches.length) throw Error("Cockpit released");
      const model = mount(eye, flight);
      for (const batch of batches) batch.instances[0].model.set(model);
      bow.metallic = dash.metallic = obs.darkness;
      warn(brow, obs, nav);
      landing(indicators, obs);
      actuate(model, grip, scanner, obs, nav);
      indicate(lcd, obs, nav);
      propulsion(left, obs);
      course(right, obs, nav);
      approach(approachDisplay, obs, nav);
      return batches;
    }
    return { update, inspect: () => ({ meshes: batches.length, bytes, triangles }) };
  });
}
