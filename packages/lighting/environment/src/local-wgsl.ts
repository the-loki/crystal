const parameters = /* wgsl */ `
struct Capture {
  eye:vec4f,
  sun:vec4f,
  color:vec4f,
  ambient:vec4f,
}
`;

export const localOverlay =
  parameters +
  /* wgsl */ `
@group(2) @binding(22) var localRadiance:texture_cube<f32>;
@group(2) @binding(23) var<uniform> localProbe:Capture;

fn localSpecular(sky:vec3f,p:vec3f,d:vec3f,rough:f32)->vec3f{
  let offset=p-localProbe.eye.xyz;
  let influence=1.-smoothstep(.57,1.,length(offset)/localProbe.sun.w);
  let weight=influence*localProbe.color.w*(1.-smoothstep(.3,.64,rough));
  if(weight<=0.){return sky;}
  let projected=d*localProbe.ambient.w+offset;
  let ray=select(projected,d,dot(projected,projected)<1e-6);
  let mip=max(0.,log2(max(1.,rough*rough*f32(textureDimensions(localRadiance).x))));
  let local=textureSampleLevel(localRadiance,mapSampler,ray,mip);
  return local.rgb*weight+sky*(1.-weight*local.a);
}
`;

export const captureSource =
  parameters +
  /* wgsl */ `
struct ObjectData {
  model:mat4x4f,
  tint:vec4f,
}
@group(0) @binding(0) var<uniform> capture:Capture;
@group(0) @binding(1) var<storage,read> items:array<ObjectData>;

struct Out {
  @builtin(position) clip:vec4f,
  @location(0) delta:vec3f,
  @location(1) light:vec3f,
}
fn projectFace(d:vec3f,face:u32)->vec3f{
  switch(face){
    case 0:{return vec3f(-d.z,d.y,d.x);}
    case 1:{return vec3f(d.z,d.y,-d.x);}
    case 2:{return vec3f(d.x,-d.z,d.y);}
    case 3:{return vec3f(d.x,d.z,-d.y);}
    case 4:{return vec3f(d.x,d.y,d.z);}
    default:{return vec3f(-d.x,d.y,-d.z);}
  }
}
@vertex fn captureVertex(
  @builtin(instance_index) index:u32,
  @location(0) p:vec3f,
  @location(1) normal:vec3f,
  @location(2) color:vec3f,
)->Out{
  let capacity=arrayLength(&items);
  let obj=items[index%capacity];
  let m=obj.model;
  let d=(m*vec4f(p,1.)).xyz-capture.eye.xyz;
  let projected=projectFace(d,index/capacity);
  let cofactor=(
    normal.x*cross(m[1].xyz,m[2].xyz)+
    normal.y*cross(m[2].xyz,m[0].xyz)+
    normal.z*cross(m[0].xyz,m[1].xyz));
  let positive=dot(m[0].xyz,cross(m[1].xyz,m[2].xyz))>=0.;
  let n=cofactor*select(-1.,1.,positive)*inverseSqrt(max(dot(cofactor,cofactor),1e-20));
  let diffuse=capture.ambient.rgb+max(0.,dot(n,capture.sun.xyz))*capture.color.rgb*.318309886;
  return Out(vec4f(projected.xy,.05,projected.z),d,color*obj.tint.rgb*(diffuse+obj.tint.w));
}
@fragment fn captureFragment(f:Out)->@location(0) vec4f{
  let a=1.-smoothstep(.71,1.,length(f.delta)/capture.eye.w);
  return vec4f(clamp(f.light,vec3f(0.),vec3f(65504.))*a,a);
}
`;
