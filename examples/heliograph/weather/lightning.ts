import type { Vec3 } from "@crystal/geometry";
import type { Batch, SurfaceProgram } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { type Port, ribbon } from "../wake/ribbon.ts";
import { channels, emit, strikeCapacity } from "./bolt.ts";
import { exposure, type Front } from "./front.ts";

const electric: SurfaceProgram = () => ({
  body: /* wgsl */ `
 if(materialVariant()==2060u) {
  let t=abs(uv.x);
  let width=.038+.047*f.color.g;
  let core=1.-smoothstep(width*.5,width*1.66,t);
  let corona=exp(-4.2*t)*(1.-smoothstep(.5,1.,t));
  let wall=exp(-t*t*61.);
  s.normal=unit(frame.eye.xyz-f.world);
  s.albedo=vec3f(0.);
  s.metallic=1.;
  s.roughness=1.;
  s.occlusion=0.;
  s.emission=vec3f(.44,.615,1.)*(1.91+wall*1.3)+vec3f(7.6,8.74,11.2)*core;
  s.opacity=f.color.r*(.53*core+.19*wall+.27*corona);
  if(s.opacity<.001){discard;}
  return s;
 }
 `,
});

function illumination(main: Vec3[], energy: number) {
  return [34, 101].map((at) => ({
    type: "point" as const,
    position: main[at],
    radius: 1780,
    intensity: energy * 346000,
    color: [0.48, 0.637, 1] as Vec3,
  }));
}

export function lightning(renderer: Port, storm: Front, memory: Memory) {
  return ResourceScope.build((scope) => {
    const panel = scope.own(
      ribbon(
        renderer,
        "Lightning channels",
        strikeCapacity,
        { variant: 2060, surfaceWGSL: electric },
        memory,
      ),
    );
    const { sheet } = panel;
    let seed = -1,
      energy = 0;
    let paths: ReturnType<typeof channels> = [];
    let lights: ReturnType<typeof illumination> = [];
    const empty: Batch[] = [];
    function update(eye: Vec3, time: number, rain: number) {
      const flash = storm.at(time);
      energy = flash ? exposure(flash, eye, rain) : 0;
      if (!flash || energy < 0.002) {
        energy = 0;
        if (lights.length) lights = [];
        return empty;
      }
      if (seed !== flash.seed) {
        seed = flash.seed;
        paths = channels(flash);
      }
      sheet.begin(flash.point, energy);
      emit(sheet, paths, eye);
      panel.upload();
      lights = illumination(paths[0].points, energy);
      return panel.batches;
    }
    return {
      update,
      lights: () => lights,
      cloud() {
        if (!energy) return;
        return {
          position: paths[0].points[22],
          radius: 1090,
          color: [1.282 * energy, 1.885 * energy, 3.164 * energy] as Vec3,
        };
      },
      inspect: () => ({ energy, lights: lights.length, segments: energy > 0 ? sheet.count : 0 }),
    };
  });
}
