import type { Optional } from "@crystal/core";
import { invert } from "@crystal/geometry";
import { timedPass } from "@crystal/graph";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { SceneView, ViewContext } from "./index.ts";
import type { Inspection } from "./inspection.ts";

export const bytes = 112;
const code = /* wgsl */ `
struct Inspection {
  clipToWorld:mat4x4f,
  eye:vec3f, logRange:f32,
  size:vec2f, mode:f32, gain:f32,
  exposure:f32
}
@group(0) @binding(0) var<uniform> data:Inspection;
@group(0) @binding(1) var depth:texture_depth_2d;
@group(0) @binding(2) var surface:texture_2d<f32>;
@group(0) @binding(3) var indirect:texture_2d<f32>;
@group(0) @binding(4) var motion:texture_2d<f32>;

@vertex fn triangle(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  let p=vec2f(f32((i<<1u)&2u),f32(i&2u));
  return vec4f(p*2.-1.,0.,1.);
}

fn normal(encoded:vec2f)->vec3f {
  let p=encoded*2.-1.;
  let z=1.-abs(p.x)-abs(p.y);
  return normalize(vec3f(p+select(vec2f(-1.),vec2f(1.),p<vec2f(0.))*max(-z,0.),z));
}
fn distanceRamp(pixel:vec2i,z:f32)->vec3f {
  let uv=(vec2f(pixel)+.5)/vec2f(textureDimensions(depth));
  let h=data.clipToWorld*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),z,1.);
  let d=distance(data.eye,h.xyz/max(h.w,1e-10));
  let t=saturate(log2(1.+d)/data.logRange);
  let cold=mix(vec3f(.045,.12,.26),vec3f(.08,.84,.9),min(t*2.,1.));
  return mix(cold,vec3f(1.,.67,.28),max(t*2.-1.,0.));
}
fn vectors(v:vec2f)->vec3f {
  let m=length(v);
  let dir=v/max(.0001,m);
  let rgb=vec3f(dir.x,dot(dir,vec2f(-.5,.866)),dot(dir,vec2f(-.5,-.866)));
  return mix(vec3f(.04,.065,.1),.54+.46*rgb,1.-exp(-m*data.gain*.18));
}
fn channelColor(pixel:vec2i)->vec3f {
  let z=textureLoad(depth,pixel,0);
  if(z==0.){return vec3f(.032,.054,.085);}
  let s=textureLoad(surface,pixel,0);
  let light=textureLoad(indirect,pixel,0);
  switch(u32(data.mode)){
    case 1u: {return distanceRamp(pixel,z);}
    case 2u: {return normal(s.xy)*.5+.5;}
    case 3u: {return vec3f(s.b);}
    case 4u: {return vec3f(light.a);}
    case 5u: {
      let x=light.rgb*(data.gain/data.exposure);
      return sqrt(x/(1.+x));
    }
    default: {return vectors(textureLoad(motion,pixel,0).xy);}
  }
}
override srgb:bool;
@fragment fn shade(@builtin(position) p:vec4f)->@location(0) vec4f {
  let size=vec2f(textureDimensions(depth));
  let pixel=min(vec2i(p.xy*size/data.size),vec2i(size)-1);
  let rgb=channelColor(pixel);
  if(srgb){
    let linear=select(pow((rgb+.055)/1.055,vec3f(2.4)),rgb/12.92,rgb<=vec3f(.04045));
    return vec4f(linear,1.);
  }
  return vec4f(rgb,1.);
}
`;

function bind(device: GPUDevice, pipeline: GPURenderPipeline, params: GPUBuffer, view: SceneView) {
  const { renderer } = view;
  const cache = new WeakMap<GPUTexture, GPUBindGroup>();
  return () => {
    const { depth, normalRoughness, indirect, camera, preExposure } = renderer.screenInputs();
    if (!normalRoughness || !indirect) throw Error("Missing surface attachments");
    let group = cache.get(depth);
    if (!group) {
      const motion = view.temporal ? renderer.temporalInputs().motion : normalRoughness;
      group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: params } },
          ...[depth, normalRoughness, indirect, motion].map((texture, i) => ({
            binding: i + 1,
            resource: texture.createView(),
          })),
        ],
      });
      cache.set(depth, group);
    }
    return { group, camera, preExposure };
  };
}

export function inspectionProgram(
  device: GPUDevice,
  format: GPUTextureFormat,
  view: SceneView,
  memory: Optional<Memory>,
): { draw(ctx: ViewContext, settings: Inspection, mode: number): void; destroy(): void } {
  return ResourceScope.build((scope) => {
    const label = "Surface inspection";
    const reservation = memory?.reserve(label, { ram: bytes, vram: bytes });
    if (reservation) scope.defer(() => reservation.release(device.queue.onSubmittedWorkDone()));
    const module = device.createShaderModule({ label, code });
    const pipeline = device.createRenderPipeline({
      label,
      layout: "auto",
      vertex: { module, entryPoint: "triangle" },
      fragment: {
        module,
        entryPoint: "shade",
        constants: { srgb: Number(format.endsWith("-srgb")) },
        targets: [{ format }],
      },
    });
    const values = new Float32Array(bytes / 4);
    const params = scope.own(
      device.createBuffer({
        label,
        size: bytes,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      }),
    );
    const bindings = bind(device, pipeline, params, view);
    function draw({ encoder, target, output }: ViewContext, settings: Inspection, mode: number) {
      const { width, height } = output;
      const cut = Math.round(settings.split * width);
      if (cut >= width) return;
      const { group, camera, preExposure } = bindings();
      if (settings.mode === "depth") values.set(invert(camera.viewProjection));
      values.set(camera.position, 16);
      values.set(
        [
          Math.log2(settings.range + 1),
          width,
          height,
          mode,
          settings.gain,
          Math.max(preExposure, 0.00001),
        ],
        19,
      );
      device.queue.writeBuffer(params, 0, values);
      const pass = encoder.beginRenderPass(
        timedPass(encoder, {
          label,
          colorAttachments: [{ view: target, loadOp: "load", storeOp: "store" }],
        }),
      );
      try {
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.setScissorRect(cut, 0, width - cut, height);
        pass.draw(3);
      } finally {
        pass.end();
      }
    }
    return { draw };
  });
}
