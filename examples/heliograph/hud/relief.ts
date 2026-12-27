import type { Sprite, SpriteBatch } from "@crystal/2d";
import { type Memory, ResourceScope } from "@crystal/engine";
import { type HeightAt, limit } from "../flight/terrain.ts";
import { type Chart, heights } from "./chart.ts";

const relief = /* wgsl */ `
fn level(uv:vec2f)->f32{ return textureSampleLevel(atlas,sampling,uv,0.).r; }
fn contour(h:f32,step:f32)->f32{
 let width=max(.001,fwidth(h)/step);
 let q=abs(fract(h/step+.5)-.5);
 return (1.-smoothstep(.08*width,1.12*width,q))*(1.-smoothstep(.3,.8,width));
}
fn shade(texel:vec4f,uv:vec2f,tint:vec4f,data:vec4f)->vec4f{
 let p=data.xy+uv*data.z;
 let d=max(fwidth(p)*.82,vec2f(1.)/vec2f(textureDimensions(atlas)));
 let offset=vec2f(d.x,0);
 let east=level(p+offset);
 let west=level(p-offset);
 let north=level(p-offset.yx);
 let south=level(p+offset.yx);
 let h=(level(p)*4.+north+south+east+west)*.125;
 let n=normalize(vec3f((west-east)*2.1,64000.*d.x,(north-south)*2.1));
 let diffuse=dot(n,vec3f(-.624,.562,-.544));
 let rock=mix(vec3f(.175,.184,.164),vec3f(.55,.422,.305),smoothstep(8.,1530.,h));
 let top=mix(rock,vec3f(.88,.78,.61),smoothstep(1480.,2440.,h));
 let relief=top*(.55+.78*diffuse);
 let elevation=select(50.,100.,data.z>.3);
 let inks=.44*contour(h,elevation*5.)+.18*contour(h,elevation);
 let land=relief*mix(1.,.14,inks)+smoothstep(0.,.48,1.-n.y)*vec3f(.04,.022,.009);
 let water=mix(vec3f(.126,.438,.452),vec3f(.023,.144,.2),smoothstep(0.,56.,-h));
 let rim=(1.-smoothstep(0.,max(1.5,fwidth(h)*1.45),abs(h)))*.46;
 let coast=mix(water,land,smoothstep(-1.,1.,h));
 let rgb=mix(coast,vec3f(.61,.906,.859),rim);
 return vec4f(rgb,tint.a);
}
`;
export type Relief = ReturnType<typeof createRelief>;
export function createRelief(
  device: GPUDevice,
  memory: Memory,
  batch: SpriteBatch,
  at: HeightAt,
  reliefAt: HeightAt,
) {
  return ResourceScope.build((scope) => {
    const width = 2048;
    const size = { width, height: width };
    const bytes = width * width * 2;
    const ticket = memory.reserve("Survey relief", { vram: bytes });
    scope.defer(() => ticket.release(device.queue.onSubmittedWorkDone()));
    const texture = scope.own(
      device.createTexture({
        label: "Survey contours",
        size,
        format: "r16float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      }),
    );
    const scratch = memory.reserve("Survey relief staging", { ram: bytes });
    try {
      const values = heights(width, reliefAt);
      device.queue.writeTexture({ texture }, values.buffer, { bytesPerRow: width * 2 }, size);
    } finally {
      scratch.release();
    }
    const material = batch.material(relief);
    function base({ box, startX, startZ, range }: Chart, radius = 0): Sprite {
      const diameter = limit * 2;
      return {
        ...box,
        texture,
        material,
        radius,
        layer: 0,
        data: [(startX + limit) / diameter, (startZ + limit) / diameter, range / diameter, 0],
      };
    }
    return { base, at };
  });
}
