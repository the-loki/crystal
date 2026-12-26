import { multiply, plane, transform } from "@crystal/geometry";
import type { Batch, Instance, Vec3 } from "@crystal/renderer";
import type { ResourceScope } from "@crystal/resources";
import { activeFlocks, flight } from "./flock.ts";
import { pelican, shoulder, wrist } from "./pelican.ts";
import { silhouette, silhouetteLight } from "./silhouette.ts";
import type { Port } from "./station.ts";
import type { HeightAt } from "./water.ts";

export function poseBird(sample: ReturnType<typeof flight>, scale: number) {
  const body = transform(sample.position, sample.rotation, scale);
  const models = [body];
  for (const s of [-1, 1]) {
    const inner = multiply(
      body,
      transform([shoulder[0] * s, shoulder[1], shoulder[2]], [0, 0, s * sample.shoulder]),
    );
    const bend = Math.max(0, -sample.wrist);
    const hand = transform(
      [wrist[0] * s, wrist[1], wrist[2]],
      [bend * 0.16, s * bend * 0.42, s * sample.wrist],
    );
    const side = s < 0 ? 1 : 2;
    models[side] = inner;
    models[side + 2] = multiply(inner, hand);
  }
  return models;
}

export const featherLight = /* wgsl */ `
  ${silhouetteLight}
  if(kind==1512u){
    let wing=f.material.x>.25;
    let span=select(uv.x,uv.y,wing);
    let across=select(uv.y,abs(uv.x*2.-1.),wing);
    let pixel=max(uvWidth.x,uvWidth.y);
    let close=1.-smoothstep(.012,.092,pixel);
    let weave=1.-smoothstep(.004,.019,pixel);
    let turn=worldNoise(vec2f(span*11.3,across*3.7));
    let line=span*select(31.,13.,wing)+turn*.88+.62*across;
    let vane=abs(fract(line)-.5)*2.;
    let cover=fract(across*select(12.,5.,wing)-vane*vane*.38+turn+.06*line);
    let overlap=(smoothstep(.71,.97,cover)-.5)*smoothstep(.16,.94,across);
    let fibre=worldNoise(vec2f(span*118.+across*18.,across*21.+turn));
    let white=smoothstep(.084,.54,base.b);
    let light=1.+(.15*overlap+.12*(turn-.5)-.083*vane*vane)*close+.31*(fibre-.5)*weave;
    s.albedo=base*mix(1.,light,white);
    s.occlusion=select(1.,.71+.29*smoothstep(.0,.38,span),f.material.x==.5);
    let back=max(0.,-dot(frame.sun.xyz,s.normal));
    s.emission=base*.045*frame.radiance.rgb*back;
    s.roughness=.77;
    s.metallic=0.;
    return s;
  }
`;

function member(id: string, i: number) {
  const size = 0.967 + 0.041 * Math.cos(2.17 * i);
  const shade = 1 - 0.096 * Math.sin(i * 1.43) ** 2;
  const tint: Vec3 = [shade, shade, shade];
  const pieces: Instance[] = Array.from({ length: 5 }, (_, j) => ({
    model: transform(),
    roughness: j === 0 ? 0 : j < 3 ? 0.5 : 1,
    motionId: `lagoon/pelican/${id}/${i}/${j}`,
    tint,
  }));
  const shadeInstance: Instance = { model: transform(), motionId: `lagoon/silhouette/${id}/${i}` };
  return { size, pieces, shadeInstance };
}

export function birds(renderer: Port, scope: ResourceScope, heightAt: HeightAt) {
  const routes = activeFlocks(heightAt);
  if (!routes.length) return () => {};
  const pbr = scope.own(renderer.createMaterial({ variant: 1512 }));
  function layer(fine: boolean) {
    return pelican(fine).map((mesh) => ({
      mesh: scope.own(renderer.createMesh(mesh)),
      pbr,
      instances: [] as Instance[],
      surface: "custom" as const,
      castShadow: false,
    }));
  }
  const near = layer(true),
    far = layer(false);
  const projections: Instance[] = [];
  const shadows: Batch = {
    mesh: scope.own(renderer.createMesh(plane())),
    pbr: scope.own(renderer.createMaterial({ variant: 1513 })),
    surface: "custom",
    castShadow: false,
    transparent: true,
    instances: projections,
  };
  const groups = routes.map((line) => ({
    line,
    flock: Array.from({ length: line.count }, (_, i) => member(line.id, i)),
  }));
  return (batches: Batch[], eye: Vec3, time: number, craft: Vec3) => {
    for (const row of near) row.instances.length = 0;
    for (const row of far) row.instances.length = 0;
    projections.length = 0;
    if (eye[1] > 940) return;
    for (const { line, flock } of groups) {
      if (
        Math.abs(eye[0] - line.x) > line.radius + 960 ||
        Math.abs(eye[2] - line.z) > line.radius + 960
      )
        continue;
      const lead = flight(line, 0, time, craft);
      const d = Math.hypot(
        lead.position[0] - eye[0],
        lead.position[1] - eye[1],
        lead.position[2] - eye[2],
      );
      if (d > 900) continue;
      const layer = d < 135 ? near : far;
      const fade = Math.min(1, (920 - d) / 246);
      for (const [i, bird] of flock.entries()) {
        const sample = i ? flight(line, i, time, craft) : lead;
        const poses = poseBird(sample, bird.size * fade);
        if (layer === near && silhouette(poses, sample.rotation[1], d, bird.shadeInstance))
          projections.push(bird.shadeInstance);
        for (let j = 0; j < 5; j++) {
          const piece = bird.pieces[j];
          piece.model = poses[j];
          layer[j].instances.push(piece);
        }
      }
    }
    if (near[0].instances.length) batches.push(...near);
    if (far[0].instances.length) batches.push(...far);
    if (projections.length) batches.push(shadows);
  };
}
