import { createRain, rainMesh } from "@crystal/effects";
import { transform, type Vec3 } from "@crystal/geometry";
import type { GPUFrame } from "@crystal/gpu";
import type { Batch, Renderer, SurfaceProgram } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";

const streak: SurfaceProgram = () => ({
  body: /* wgsl */ `
 if(materialVariant()==2061u){
  let across=exp(-4.9*uv.x*uv.x);
  let along=(1.-smoothstep(.35,1.,abs(uv.y)))*(.735+.265*uv.y);
  let eye=unit(frame.eye.xyz-f.world);
  let lit=pow(saturate(dot(-eye,frame.sun.xyz)),8.);
  let glint=pow(f.color.g,5.);
  s.normal=eye;
  s.metallic=1.;
  s.albedo=vec3f(0.);
  s.roughness=1.;
  s.occlusion=0.;
  s.emission=vec3f(.62,.794,1.)*(.54+glint*.38+lit*.51+.39*frame.surfaceParams.y);
  s.opacity=across*along*f.color.r*.321;
  if(s.opacity<.003){discard;}
  return s;
 }
 `,
});
const drops = 16384;
const radius = 32;
const max = radius + 2;
export function shower(device: GPUDevice, renderer: Renderer, memory: Memory) {
  return ResourceScope.build((scope) => {
    const staging = memory.reserve("Rain initialization", { ram: drops * (192 + 24) });
    const mesh = (() => {
      try {
        return scope.own(renderer.createDynamicMesh(rainMesh(drops), "storage"));
      } finally {
        staging.release();
      }
    })();
    const field = scope.own(createRain(device, mesh.vertex, { memory, seed: 72341 }));
    const pbr = scope.own(renderer.createMaterial({ variant: 2061, surfaceWGSL: streak }));
    const model = transform();
    const batches: Batch[] = [
      {
        surface: "custom",
        mesh,
        pbr,
        castShadow: false,
        transparent: true,
        instances: [{ model }],
      },
    ];
    const empty: Batch[] = [];
    let active = false;
    function update(frame: GPUFrame, eye: Vec3, time: number, strength: number, velocity?: Vec3) {
      if (strength < 0.002) {
        active = false;
        return empty;
      }
      active = field.encode(frame.encoder, {
        time,
        eye,
        ...(velocity && { velocity }),
        strength,
        radius,
        wind: [6.7, 1.84],
        speed: 13.4,
        width: Math.max(0.00067, 0.87 / frame.height),
        maxLength: 1.29,
        shutter: 0.0128,
      });
      mesh.invalidate([-max, -max, -max], [max, max, max]);
      model.set(eye, 12);
      return batches;
    }
    return { update, inspect: () => ({ active, ...field.inspect() }) };
  });
}
